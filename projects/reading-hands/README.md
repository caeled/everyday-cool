# Reading Hands

Point a camera at someone signing — or open a video of them — and take the gist of
what they say. Sign glosses in the signer's own order, read entirely on your own
machine.

- `index.html` — the reader. Camera or video file in; MediaPipe HandLandmarker
  finds the dominant hand; the SignStream model names its three best guesses per
  sign; a sign joins the gist after three agreeing readings above threshold.
  Fingerspelled letters assemble into words.
- `lesson.html` — the lesson: ASL as its own language (topic-comment, negation
  late, "to be" implied and left for the reader), how the reader works, what a
  hundred signs buys, and the honest limits.
- `models/` — the SignStream recognizer (`model.onnx`, MIT, Harshil P) and its
  label file (`model_meta.json`): 100 WLASL signs + A–Z + DEL / SPACE / NOTHING,
  a BiGRU over 16-frame windows of one hand's 21 landmarks, normalized wrist-
  relative, scaled by wrist-to-middle-MCP distance. Vendored so the page never
  depends on the upstream repo being up.
- `SIGNSTREAM-LICENSE.txt` — the MIT license covering the model and the
  normalization/buffer contract this page follows.

Libraries load from CDN at runtime (MediaPipe tasks-vision, ONNX Runtime Web);
the hand-landmarker model loads from Google's MediaPipe model storage. Camera
frames are processed locally and never uploaded.

Not an interpreter. A gist reader, with its confidence showing.
