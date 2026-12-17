package com.fatum.client

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale

class MainActivity : TauriActivity() {
  override val handleBackNavigation: Boolean = false
  private var appWebView: WebView? = null

  private data class PendingTtsRequest(
    val utteranceId: String,
    val text: String,
    val voiceId: String,
    val rate: Float,
    val volume: Float
  )

  private val ttsLock = Any()
  private var ttsEngine: TextToSpeech? = null
  @Volatile private var ttsReady: Boolean = false
  @Volatile private var ttsInitFailed: Boolean = false
  private var pendingTtsRequest: PendingTtsRequest? = null
  private var audioFocusRequest: AudioFocusRequest? = null

  private fun ensureTtsInitialized() {
    synchronized(ttsLock) {
      if (ttsEngine != null) return
      ttsReady = false
      ttsInitFailed = false
      try {
        ttsEngine = TextToSpeech(applicationContext) { status ->
          var queued: PendingTtsRequest? = null
          synchronized(ttsLock) {
            if (status == TextToSpeech.SUCCESS) {
              ttsReady = true
              ttsInitFailed = false
              ttsEngine?.let { engine ->
                val attrs = AudioAttributes.Builder()
                  .setUsage(AudioAttributes.USAGE_MEDIA)
                  .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                  .build()
                engine.setAudioAttributes(attrs)
                engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                  override fun onStart(utteranceId: String?) {
                    // Playback started
                  }

                  override fun onDone(utteranceId: String?) {
                    abandonTtsAudioFocus()
                    emitTtsEvent(utteranceId, "done", "")
                  }

                  @Deprecated("Deprecated in Java")
                  override fun onError(utteranceId: String?) {
                    abandonTtsAudioFocus()
                    emitTtsEvent(utteranceId, "error", "Ошибка системного TTS Android.")
                  }

                  override fun onError(utteranceId: String?, errorCode: Int) {
                    abandonTtsAudioFocus()
                    emitTtsEvent(
                      utteranceId,
                      "error",
                      "Ошибка системного TTS Android (код $errorCode)."
                    )
                  }

                  override fun onStop(utteranceId: String?, interrupted: Boolean) {
                    abandonTtsAudioFocus()
                    emitTtsEvent(utteranceId, "stopped", "")
                  }
                })
              }
              queued = pendingTtsRequest
              pendingTtsRequest = null
            } else {
              ttsReady = false
              ttsInitFailed = true
              queued = pendingTtsRequest
              pendingTtsRequest = null
            }
          }

          queued?.let { req ->
            if (ttsReady) {
              performTtsSpeak(req)
            } else {
              emitTtsEvent(
                req.utteranceId,
                "error",
                "Системный TTS Android не инициализирован. Проверьте «Синтез речи» в настройках телефона."
              )
            }
          }
        }
      } catch (e: Exception) {
        ttsReady = false
        ttsInitFailed = true
        Logger.error("TextToSpeech init failed: ${e.message}")
      }
    }
  }

  private fun emitTtsEvent(utteranceId: String?, eventType: String, message: String) {
    val id = utteranceId ?: ""
    val js = "(function(){ if (typeof window.__fatumTtsEvent === 'function') { window.__fatumTtsEvent(${JSONObject.quote(id)}, ${JSONObject.quote(eventType)}, ${JSONObject.quote(message)}); } })()"
    runOnUiThread {
      appWebView?.evaluateJavascript(js, null)
    }
  }

  private fun requestTtsAudioFocus() {
    val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
      val focusReq = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(attrs)
        .setAcceptsDelayedFocusGain(false)
        .setWillPauseWhenDucked(false)
        .build()
      audioFocusRequest = focusReq
      audioManager.requestAudioFocus(focusReq)
    } else {
      @Suppress("DEPRECATION")
      audioManager.requestAudioFocus(
        null,
        AudioManager.STREAM_MUSIC,
        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
      )
    }
  }

  private fun abandonTtsAudioFocus() {
    val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      audioFocusRequest?.let {
        audioManager.abandonAudioFocusRequest(it)
      }
      audioFocusRequest = null
    } else {
      @Suppress("DEPRECATION")
      audioManager.abandonAudioFocus(null)
    }
  }

  private fun hasCyrillic(text: String): Boolean {
    for (ch in text) {
      if (ch in '\u0400'..'\u04FF') return true
    }
    return false
  }

  private fun pickDefaultVoiceForText(engine: TextToSpeech, text: String): Voice? {
    val voices = try {
      engine.voices
    } catch (_: Exception) {
      null
    } ?: return null

    val preferLang = if (hasCyrillic(text)) "ru" else Locale.getDefault().language.lowercase(Locale.ROOT)
    val candidates = voices.filter { v ->
      v.locale.language.equals(preferLang, ignoreCase = true) &&
        !v.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
    }
    if (candidates.isEmpty()) return null

    // Prefer offline local voices with higher quality
    return candidates.sortedWith(
      compareBy<Voice> { it.isNetworkConnectionRequired }
        .thenByDescending { it.quality }
        .thenBy { it.latency }
    ).firstOrNull()
  }

  private fun performTtsSpeak(req: PendingTtsRequest): Boolean {
    val engine = synchronized(ttsLock) { ttsEngine }
    if (engine == null || !ttsReady) {
      emitTtsEvent(
        req.utteranceId,
        "error",
        "Системный TTS Android не готов к воспроизведению."
      )
      return false
    }

    return try {
      engine.setSpeechRate(req.rate.coerceIn(0.5f, 2.0f))
      engine.setPitch(1.0f)

      val targetVoiceId = req.voiceId.trim()
      if (targetVoiceId.isNotEmpty()) {
        val matched = engine.voices?.firstOrNull { it.name == targetVoiceId }
        if (matched != null) {
          engine.voice = matched
        }
      } else {
        val autoVoice = pickDefaultVoiceForText(engine, req.text)
        if (autoVoice != null) {
          engine.voice = autoVoice
        } else if (hasCyrillic(req.text)) {
          engine.language = Locale("ru", "RU")
        }
      }

      requestTtsAudioFocus()

      val params = Bundle().apply {
        putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, req.volume.coerceIn(0f, 1f))
        putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC)
      }

      val res = engine.speak(req.text, TextToSpeech.QUEUE_FLUSH, params, req.utteranceId)
      if (res != TextToSpeech.SUCCESS) {
        abandonTtsAudioFocus()
        emitTtsEvent(
          req.utteranceId,
          "error",
          "Не удалось запустить озвучку на устройстве (код $res)."
        )
        false
      } else {
        true
      }
    } catch (e: Exception) {
      abandonTtsAudioFocus()
      emitTtsEvent(
        req.utteranceId,
        "error",
        "Ошибка запуска системного TTS: ${e.message ?: "unknown"}"
      )
      false
    }
  }

  inner class FatumAndroidBridge {
    @JavascriptInterface
    fun shareTextFile(fileName: String, content: String, mimeType: String): Boolean {
      return try {
        val rawName = fileName.trim()
          .replace("/", "_")
          .replace("\\", "_")
          .replace("..", "_")
        val safeName = if (rawName.isEmpty()) "export.json" else rawName
        val resolvedMime = mimeType.substringBefore(";").trim().ifEmpty { "application/json" }

        val exportsDir = File(cacheDir, "exports")
        if (!exportsDir.exists()) {
          exportsDir.mkdirs()
        }
        // Keep cache tidy by removing exports older than 1 hour
        val cutoff = System.currentTimeMillis() - 3_600_000L
        exportsDir.listFiles()?.forEach { existing ->
          if (existing.isFile && existing.lastModified() < cutoff) {
            existing.delete()
          }
        }

        val outFile = File(exportsDir, safeName)
        outFile.writeText(content, Charsets.UTF_8)

        val uri = FileProvider.getUriForFile(
          this@MainActivity,
          "${packageName}.fileprovider",
          outFile
        )

        val sendIntent = Intent(Intent.ACTION_SEND).apply {
          type = resolvedMime
          putExtra(Intent.EXTRA_STREAM, uri)
          putExtra(Intent.EXTRA_SUBJECT, safeName)
          putExtra(Intent.EXTRA_TITLE, safeName)
          clipData = ClipData.newRawUri(safeName, uri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        val chooser = Intent.createChooser(sendIntent, safeName).apply {
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        runOnUiThread {
          startActivity(chooser)
        }
        true
      } catch (e: Exception) {
        Logger.error("shareTextFile failed: ${e.message}")
        false
      }
    }

    @JavascriptInterface
    fun shareBinaryFile(fileName: String, base64Content: String, mimeType: String): Boolean {
      return try {
        val rawName = fileName.trim()
          .replace("/", "_")
          .replace("\\", "_")
          .replace("..", "_")
        val safeName = if (rawName.isEmpty()) "export.bin" else rawName
        val resolvedMime = mimeType.substringBefore(";").trim().ifEmpty { "application/octet-stream" }

        val exportsDir = File(cacheDir, "exports")
        if (!exportsDir.exists()) {
          exportsDir.mkdirs()
        }
        val cutoff = System.currentTimeMillis() - 3_600_000L
        exportsDir.listFiles()?.forEach { existing ->
          if (existing.isFile && existing.lastModified() < cutoff) {
            existing.delete()
          }
        }

        val bytes = android.util.Base64.decode(base64Content, android.util.Base64.DEFAULT)
        val outFile = File(exportsDir, safeName)
        outFile.writeBytes(bytes)

        val uri = FileProvider.getUriForFile(
          this@MainActivity,
          "${packageName}.fileprovider",
          outFile
        )

        val sendIntent = Intent(Intent.ACTION_SEND).apply {
          type = resolvedMime
          putExtra(Intent.EXTRA_STREAM, uri)
          putExtra(Intent.EXTRA_SUBJECT, safeName)
          putExtra(Intent.EXTRA_TITLE, safeName)
          clipData = ClipData.newRawUri(safeName, uri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        val chooser = Intent.createChooser(sendIntent, safeName).apply {
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        runOnUiThread {
          startActivity(chooser)
        }
        true
      } catch (e: Exception) {
        Logger.error("shareBinaryFile failed: ${e.message}")
        false
      }
    }

    @JavascriptInterface
    fun ttsIsReady(): Boolean {
      return ttsReady
    }

    @JavascriptInterface
    fun ttsListVoices(): String {
      if (!ttsReady && !ttsInitFailed) {
        ensureTtsInitialized()
      }
      val engine = synchronized(ttsLock) { ttsEngine }
      if (engine == null || !ttsReady) {
        return "[]"
      }

      return try {
        val ruLocale = Locale("ru")
        val voices = engine.voices
          ?.filter { v ->
            !v.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
          }
          ?.sortedWith(
            compareBy<Voice> { voice ->
              when (voice.locale.language.lowercase(Locale.ROOT)) {
                "ru" -> 0
                "en" -> 1
                else -> 2
              }
            }
              .thenBy { it.isNetworkConnectionRequired }
              .thenByDescending { it.quality }
              .thenBy { it.name }
          )
          .orEmpty()

        val arr = JSONArray()
        for (v in voices) {
          val langTag = v.locale.toLanguageTag()
          val langLabel = v.locale.getDisplayLanguage(ruLocale)
            .replaceFirstChar { if (it.isLowerCase()) it.titlecase(ruLocale) else it.toString() }
          val modeLabel = if (v.isNetworkConnectionRequired) "онлайн" else "офлайн"
          val shortCode = v.name
            .substringAfter("-x-", v.name)
            .removeSuffix("-local")
            .removeSuffix("-network")
          val displayName = "$langLabel ($langTag) · $shortCode [$modeLabel]"

          val obj = JSONObject().apply {
            put("id", v.name)
            put("name", displayName)
            put("lang", langTag)
            put("local", !v.isNetworkConnectionRequired)
          }
          arr.put(obj)
        }
        arr.toString()
      } catch (e: Exception) {
        Logger.error("ttsListVoices failed: ${e.message}")
        "[]"
      }
    }

    @JavascriptInterface
    fun ttsSpeak(
      utteranceId: String,
      text: String,
      voiceId: String,
      rate: Float,
      volume: Float
    ): Boolean {
      val req = PendingTtsRequest(
        utteranceId = utteranceId,
        text = text,
        voiceId = voiceId,
        rate = rate,
        volume = volume
      )

      synchronized(ttsLock) {
        if (ttsInitFailed) {
          emitTtsEvent(
            utteranceId,
            "error",
            "Системный синтезатор речи Android недоступен. Проверьте «Синтез речи» в настройках устройства."
          )
          return false
        }
        if (!ttsReady) {
          pendingTtsRequest = req
          if (ttsEngine == null) {
            ensureTtsInitialized()
          }
          return true
        }
      }

      return performTtsSpeak(req)
    }

    @JavascriptInterface
    fun ttsStop(): Boolean {
      return try {
        synchronized(ttsLock) {
          pendingTtsRequest = null
          ttsEngine?.stop()
        }
        abandonTtsAudioFocus()
        true
      } catch (e: Exception) {
        Logger.error("ttsStop failed: ${e.message}")
        false
      }
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
    )
    super.onCreate(savedInstanceState)

    ensureTtsInitialized()

    val bgColor = 0xFF0A0A0A.toInt()
    window.decorView.setBackgroundColor(bgColor)

    val contentView = findViewById<View>(android.R.id.content)
    contentView?.setBackgroundColor(bgColor)
    if (contentView != null) {
      ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, insets ->
        val sysBars = insets.getInsets(
          WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
        )
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        val bottom = maxOf(sysBars.bottom, ime.bottom)
        view.setPadding(sysBars.left, sysBars.top, sysBars.right, bottom)
        WindowInsetsCompat.CONSUMED
      }
      ViewCompat.requestApplyInsets(contentView)
    }

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val webView = appWebView
        if (webView == null) {
          moveTaskToBack(true)
          return
        }
        webView.evaluateJavascript(
          "(function(){ return typeof window.__fatumHandleBack === 'function' ? Boolean(window.__fatumHandleBack()) : false; })()"
        ) { result ->
          if (result != "true") {
            runOnUiThread {
              moveTaskToBack(true)
            }
          }
        }
      }
    })
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    appWebView = webView
    webView.setBackgroundColor(0xFF0A0A0A.toInt())
    webView.addJavascriptInterface(FatumAndroidBridge(), "FatumAndroid")
  }

  override fun onDestroy() {
    synchronized(ttsLock) {
      pendingTtsRequest = null
      try {
        ttsEngine?.stop()
        ttsEngine?.shutdown()
      } catch (_: Exception) {
      }
      ttsEngine = null
      ttsReady = false
    }
    abandonTtsAudioFocus()
    super.onDestroy()
  }
}
