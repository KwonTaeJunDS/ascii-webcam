# ASCII Webcam

**English** | [한국어](#ko)

Turn your webcam into a live, full-color ASCII world — right in the browser.

I built this to shoot Instagram Reels: run the app on a laptop, film the laptop screen with a phone, and the real world looks like it was rebuilt out of characters. It is more than a filter. Objects, hand gestures, and your face change how the screen is rendered, and there is no UI on screen — all feedback comes from characters, color, and motion.

## Demo

<!-- Add a demo GIF here, e.g. ![demo](docs/demo.gif) -->

A typical take (10–20 seconds):

1. Start on the plain webcam image.
2. 👍 Thumbs up — a short glitch, then a hard cut to color ASCII.
3. Lift a cup — characters rise from it like steam.
4. Show a phone — it turns into 0/1 and ripples spread out.
5. Open a book — it becomes green matrix text with characters raining down.
6. ✌ Victory — switch to the next render mode.
7. Lean toward the camera — more detail, then edge glitch.

Want to see it without a camera? Open `http://localhost:5173/?demo=1` (see [Install & Run](#install--run)).

## Features

- **Real-time color ASCII** at 1920×1080 using raw WebGL2: a cell background layer plus a dot-font glyph layer.
- **4 render modes** — COLOR, MATRIX, BINARY, TERMINAL.
- **Subject focus** — the person with the largest face stays bright; the background is darkened and thinned out.
- **Object reactions** (no boxes or labels, only effects):
  - Cup → characters float up like steam.
  - Phone → cells turn into `0`/`1` with expanding signal rings.
  - Book → green matrix text, with characters raining below it.
- **Hand gestures** switch modes and trigger effects (see [Controls](#controls)).
- **Face proximity & motion** — get closer for finer detail and edge glitch; moving leaves trails.
- **Falling particles** in three depth layers, in front of and behind you.
- **Tuning panel & presets** — adjust tone, grid, and detectors live; save three presets.
- **Runs locally** — models, WASM, and font are bundled. No frames are stored or sent anywhere.

## Install & Run

**Requirements:** Windows, the latest Chrome (hardware acceleration on), [Node.js](https://nodejs.org) LTS, and a webcam.

```powershell
git clone https://github.com/KwonTaeJunDS/ascii-webcam.git
cd ascii-webcam
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173), allow camera access, wait for the 4 models to load, and press **Enter**.

- Models, WASM, and the font are already in `public/`. To re-download them, run `npm run setup:assets`.
- `http://localhost:5173/?demo=1` runs on a built-in synthetic video instead of your camera. It is for checking rendering and key controls only — hands and objects are not really there to detect.

## Controls

Every gesture has a keyboard fallback.

| Action | Key | Gesture |
|---|---|---|
| Switch between the original webcam and ASCII | `Space` | 👍 Thumbs up |
| Next render mode (COLOR → MATRIX → BINARY → TERMINAL → …) | `1` `2` `3` `4` | ✌ Victory |
| Glitch burst | `G` | ✊ Fist |
| Pixel dissolve (while held) | `Z` (hold) | ✋ Open palm (hold) |
| Reverse the particles | `U` | ☝ Pointing up |
| Particles on/off | `P` | — |
| Mirror left/right | `M` | — |
| Tuning / performance panel | `D` | — |
| Help | `H` | — |
| Fullscreen | `F` | — |
| Choose camera (start screen) | `←` `→` | — |
| Start | `Enter` | — |

Hold a gesture for about 0.3 seconds to trigger it. Close the `D` and `H` panels before filming so only the canvas is visible.

## License

[MIT](LICENSE). Bundled third-party assets: MediaPipe and its models (Apache 2.0), DotGothic16 font (SIL OFL 1.1), Tweakpane (MIT). See `public/ASSETS.md`.

---

<a id="ko"></a>

# ASCII Webcam (한국어)

[English](#ascii-webcam) | **한국어**

웹캠 화면을 브라우저에서 실시간 컬러 ASCII 세계로 바꿔 줍니다.

인스타그램 릴스를 찍으려고 만들었습니다. 노트북에서 앱을 띄우고 그 화면을 휴대폰으로 촬영하면, 현실이 문자로 다시 만들어진 것처럼 보입니다. 단순한 필터가 아니라 물건, 손 제스처, 얼굴이 화면 렌더링 자체를 바꿉니다. 화면에는 UI가 없고, 모든 반응은 문자·색·움직임으로만 나타납니다.

## 데모

<!-- 데모 GIF를 여기에 추가: 예) ![demo](docs/demo.gif) -->

촬영 한 판(10~20초)의 예시입니다.

1. 원본 웹캠 화면으로 시작합니다.
2. 👍 엄지척 — 짧은 글리치 후 컬러 ASCII로 하드컷됩니다.
3. 컵을 들면 컵 위로 문자가 김처럼 피어오릅니다.
4. 폰을 보여 주면 0/1로 바뀌고 파동이 퍼집니다.
5. 책을 펼치면 녹색 매트릭스 문자로 바뀌고 글자 비가 흐릅니다.
6. ✌ 브이 — 다음 렌더 모드로 넘어갑니다.
7. 카메라에 얼굴을 가까이 가져가면 디테일이 늘고, 더 가까우면 가장자리가 글리치됩니다.

카메라 없이 보고 싶다면 `http://localhost:5173/?demo=1`을 여세요([설치 및 실행](#설치-및-실행) 참고).

## 특징

- **실시간 컬러 ASCII** — raw WebGL2로 1920×1080 출력. 셀 배경과 도트 폰트 글자의 2층 구조입니다.
- **렌더 모드 4종** — COLOR, MATRIX, BINARY, TERMINAL.
- **주인공 고정** — 가장 큰 얼굴의 인물만 밝게 남기고, 배경은 어둡고 듬성하게 처리합니다.
- **물건 반응** (박스·라벨 없이 효과만 나타남):
  - 컵 → 문자가 김처럼 피어오름
  - 폰 → 셀이 `0`/`1`로 바뀌고 신호 링이 퍼짐
  - 책 → 녹색 매트릭스 문자, 아래로 글자 비가 흐름
- **손 제스처** — 모드 전환과 효과 발동 ([조작법](#조작법) 참고).
- **얼굴 근접·움직임** — 가까이 가면 디테일과 가장자리 글리치, 움직이면 잔상이 남습니다.
- **낙하 파티클** — 깊이 3겹으로 인물 앞뒤에 흩날립니다.
- **튜닝 패널·프리셋** — 톤, 그리드, 탐지기를 실시간 조정하고 프리셋 3개를 저장합니다.
- **로컬 실행** — 모델, WASM, 폰트를 모두 포함합니다. 영상은 저장·전송하지 않습니다.

## 설치 및 실행

**준비물:** Windows, 최신 Chrome(하드웨어 가속 ON), [Node.js](https://nodejs.org) LTS, 웹캠.

```powershell
git clone https://github.com/KwonTaeJunDS/ascii-webcam.git
cd ascii-webcam
npm install
npm run dev
```

[http://localhost:5173](http://localhost:5173)에 접속해 카메라를 허용하고, 모델 4개 로딩이 끝나면 **Enter**를 누르세요.

- 모델, WASM, 폰트는 이미 `public/`에 들어 있습니다. 다시 내려받으려면 `npm run setup:assets`를 실행하세요.
- `http://localhost:5173/?demo=1`은 카메라 대신 내장 합성 영상으로 실행합니다. 렌더링과 키 조작을 확인하는 용도이며, 손이나 물건은 실제로 없으므로 탐지 반응은 볼 수 없습니다.

## 조작법

모든 제스처에는 대체 키가 있습니다.

| 동작 | 키 | 제스처 |
|---|---|---|
| 원본 웹캠 ↔ ASCII 전환 | `Space` | 👍 엄지척 |
| 다음 렌더 모드 (COLOR → MATRIX → BINARY → TERMINAL → …) | `1` `2` `3` `4` | ✌ 브이 |
| 글리치 버스트 | `G` | ✊ 주먹 |
| 픽셀 해체 (유지하는 동안) | `Z` (누르고 있기) | ✋ 손바닥 (유지) |
| 파티클 방향 반전 | `U` | ☝ 검지 위로 |
| 파티클 켜기/끄기 | `P` | — |
| 좌우 반전 | `M` | — |
| 튜닝·성능 패널 | `D` | — |
| 도움말 | `H` | — |
| 전체화면 | `F` | — |
| 카메라 선택 (시작 화면) | `←` `→` | — |
| 시작 | `Enter` | — |

제스처는 약 0.3초 동안 유지해야 인식됩니다. 촬영 전에는 `D`, `H` 패널을 닫아 캔버스만 보이게 하세요.

## 라이선스

[MIT](LICENSE). 포함된 외부 자산: MediaPipe 및 모델(Apache 2.0), DotGothic16 폰트(SIL OFL 1.1), Tweakpane(MIT). 자세한 내용은 `public/ASSETS.md`를 참고하세요.
