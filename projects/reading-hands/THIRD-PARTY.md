# Third-party credits — Reading Hands

## SignStream (the recognizer)
- `models/model.onnx` and `models/model_meta.json` are from
  [SignStream](https://github.com/erzer12/Signstream) by Harshil P,
  MIT License (full text in `SIGNSTREAM-LICENSE.txt`, vendored in this folder).
- The model is a bidirectional GRU ("sign_gru_v3") over sequences of 16 frames ×
  63 features (one hand, 21 landmarks × xyz), trained on WLASL (top-100 glosses)
  plus an ASL alphabet set; 129 classes. Reported best validation accuracy
  0.8966 on its own split (see `model_meta.json`).
- This page also follows SignStream's input contract, re-implemented here:
  wrist-relative landmark normalization scaled by the wrist→middle-finger-MCP
  distance, a 16-frame ring buffer with zero-frames for "no hand", dominant hand
  = wrist closest to frame centre, softmax top-3 reporting. The gist/commit
  logic (three agreeing readings, fingerspelling assembly) is this page's own.

## WLASL (training data, upstream)
- Li et al., "Word-level Deep Sign Language Recognition from Video: A New
  Large-scale Dataset and Methods Comparison," WACV 2020. The dataset's videos
  are not included here; only the trained model above is.

## MediaPipe (hand tracking, loaded from CDN at runtime)
- `@mediapipe/tasks-vision` 0.10.14 and the HandLandmarker model
  (`hand_landmarker.task`, float16) — Google, Apache License 2.0.
  https://developers.google.com/mediapipe

## ONNX Runtime Web (inference, loaded from CDN at runtime)
- `onnxruntime-web` 1.20.1 — Microsoft, MIT License.
  https://onnxruntime.ai

Everything else in this folder — the page, the lesson, the commit logic — is
Everyday Cool's own, under this repository's LICENSE / LICENSE-CONTENT.md.
