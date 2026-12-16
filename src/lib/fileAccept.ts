import { isAndroidPlatform } from "./platform";

// Platform-aware `<input type="file" accept="...">` strings.
//
// On Android, `RustWebChromeClient` maps `.ext` filters through `MimeTypeMap`;
// custom multi-dot extensions like `.fatum.json` or downloaded `.json` files with
// `application/octet-stream` get greyed out in Android's Document Picker.
// Using wildcard accept for document/card imports and `image/*` for avatars on Android
// ensures every file is selectable while existing JS/Rust validators check format.
const android = isAndroidPlatform();

export const ACCEPT_CHAT_BUNDLE = android
  ? "*/*"
  : ".fatum.json,.json,application/json";

export const ACCEPT_JSON_SETTINGS = android ? "*/*" : ".json,application/json";

export const ACCEPT_CHARACTER_CARD = android
  ? "*/*"
  : ".png,.json,image/png,application/json";

export const ACCEPT_AI_IMPORT = android
  ? "*/*"
  : ".json,.txt,application/json,text/plain";

export const ACCEPT_STORY_DOCUMENT = android
  ? "*/*"
  : ".txt,.md,.markdown,.docx,.pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf";

export const ACCEPT_AVATAR_IMAGE = android
  ? "image/*"
  : "image/png,image/jpeg,image/webp";
