# Daily Routine — 등교 브리핑

휴대폰으로 아침·저녁에 열어 보는 학생용 하루 루틴 웹앱입니다.

- 오늘이 **A-day / B-day / 쉬는 날** 중 무엇인지 크게 표시
- 오늘 수업 순서와 **챙길 준비물 체크리스트** (체크는 그날만 유지)
- 서울 날씨: 최고/최저 기온, 강수확률 **50% 이상이면 "Bring an umbrella"** 자동 추가
- **오후 5시 이후**에는 내일(또는 다음 등교일) 수업·준비물을 먼저 보여줌

설정(시간표, 준비물, 기준 날짜, 방학·휴일)은 처음 한 번만 입력하면 되고, **그 브라우저의 localStorage에만** 저장됩니다. 서버나 GitHub에는 올라가지 않습니다.

## 폴더 구조

```
index.html, manifest.webmanifest, icon.svg, css/style.css
js/app.js              화면 전환 (설정 ↔ 브리핑), 날짜 바뀌면 자동 새로고침
js/schedule.js         A/B day 계산, 휴일, 준비물 (순수 함수 → 테스트 대상)
js/kma.js              기상청 응답 정리, 발표 시각 계산, 우산 기준
js/weather.js          data/weather.json(기상청) → 없으면 Open-Meteo
js/storage.js          localStorage
js/views/              setup.js(처음 설정), briefing.js(아침/저녁 화면)
scripts/fetch-weather.mjs   기상청 API 호출 → data/weather.json 생성
scripts/serve.mjs      내 컴퓨터에서 실행용 간단 서버
.github/workflows/deploy.yml  테스트 → 날씨 받기 → GitHub Pages 배포 (하루 2번)
tests/                 A/B day 계산·날씨 처리 테스트
```

## 내 컴퓨터에서 실행하기

[Node.js](https://nodejs.org) 20 이상이 필요합니다. 설치할 패키지는 없습니다.

```powershell
npm start
```

브라우저에서 http://localhost:8080 을 엽니다. 같은 Wi-Fi의 휴대폰으로 보려면 `npm start -- --lan`을 실행하고, 출력된 주소로 접속합니다.

### 데모 프로필 (localhost 전용)

예시 시간표·준비물·방학·시험 일정을 한 번에 넣어 볼 수 있습니다. 시험 날짜는 오늘을 기준으로 자동 배치됩니다. 실제 웹사이트에서는 동작하지 않으며 `dev/` 폴더는 배포되지 않습니다.

- http://localhost:8080/?demo=student — 일반 모드
- http://localhost:8080/?demo=testweek — 시험 주간 모드(베타)
- http://localhost:8080/?demo=reset — 모두 지우고 처음 설정 화면으로

기상청 날씨를 내 컴퓨터에서도 받아 보려면(없으면 Open-Meteo가 대신 쓰입니다):

```powershell
$env:KMA_API_KEY = "발급받은_일반_인증키"; npm run weather
```

## 테스트

```powershell
npm test
```

- `tests/schedule.test.js`: 주말·휴일·방학 건너뛰기, 기준일이 주말/휴일인 경우, 기준일 이전 날짜, 한 학년 전체를 하루씩 직접 센 결과와 비교
- `tests/weather.test.js`: 기상청 응답 → 최고/최저/강수확률, 발표 시각 선택, 우산 기준(50%)

GitHub에 올리면 배포할 때마다 테스트가 먼저 실행되고, 실패하면 배포하지 않습니다.

## GitHub Pages로 올리기 (휴대폰에서 매일 보기)

1. **저장소 만들기**: GitHub Desktop → *File → Add local repository* → 이 폴더 선택 → *create a repository* → *Publish repository*.
   무료 계정에서 Pages를 쓰려면 **"Keep this code private" 체크를 해제**해야 합니다(공개 저장소). 공개되는 것은 코드뿐이고, 시간표 같은 개인 설정은 올라가지 않습니다.
2. **기상청 키 등록**: GitHub 저장소 페이지 → *Settings → Secrets and variables → Actions → New repository secret*
   - Name: `KMA_API_KEY`
   - Secret: 공공데이터포털에서 받은 **일반 인증키(Decoding)**
   키는 **절대 코드 파일에 넣지 마세요.** 공개 저장소에 올라가면 누구나 볼 수 있습니다.
3. **Pages 켜기**: *Settings → Pages → Build and deployment → Source*를 **GitHub Actions**로 바꿉니다.
4. **첫 배포**: *Actions* 탭 → *Test and deploy* → *Run workflow*. 끝나면 `https://<아이디>.github.io/<저장소이름>/` 주소가 나옵니다.
5. **휴대폰 홈 화면에 추가**: 그 주소를 휴대폰에서 열고
   - iPhone(Safari): 공유 버튼 → *홈 화면에 추가*
   - Android(Chrome): ⋮ 메뉴 → *홈 화면에 추가*
   그다음 앱에서 처음 설정을 한 번 하면 끝입니다.

### 날씨 갱신 방식

GitHub Actions가 **3시간마다**(기상청 발표 약 20분 뒤: 02:20, 05:20, 08:20, 11:20, 14:20, 17:20, 20:20, 23:20 한국 시간) 기상청 단기예보를 받아 `data/weather.json`으로 함께 배포합니다. 키는 GitHub Secrets에만 있어 브라우저에 노출되지 않습니다.

- GitHub 예약 실행은 몇 분~수십 분 늦을 수 있습니다. 파일이 9시간보다 오래됐거나 필요한 날짜가 없으면, 앱이 **Open-Meteo(키 불필요)**로 자동 대체합니다.
- 기상청 단기예보는 약 3일치라서, 금요일 저녁에 월요일을 볼 때처럼 범위를 벗어난 날은 Open-Meteo로 채웁니다.
- 공개 저장소에 **60일 동안 커밋이 없으면** GitHub가 예약 실행을 멈춥니다. 그때는 *Actions* 탭에서 다시 켜거나 아무 커밋이나 올리면 됩니다.

## Canvas 연결

Canvas의 과제·마감일이 Calendar와 Today에 표시되고, 시험·퀴즈(Canvas 성적 그룹 기준)는 Calendar에서 **Add as test**로 추가할 수 있습니다. 앱을 열 때 자동으로 동기화합니다(최대 3시간마다).

- 토큰과 Canvas 데이터는 **이 기기 브라우저에만** 저장됩니다. GitHub에도, 웹사이트에도 올라가지 않습니다.
- Canvas는 웹사이트에서 직접 API를 부르는 것을 막기 때문에(CORS) **중계(relay)**가 필요합니다.
  - 내 컴퓨터(`npm start`): 로컬 서버가 대신 중계하므로 설정할 것이 없습니다.
  - 웹사이트(휴대폰): 무료 **Cloudflare Worker**를 한 번 만들어 둡니다.

### Cloudflare Worker 만들기 (한 번, 약 5분)

1. https://dash.cloudflare.com 에서 무료 계정을 만듭니다.
2. **Workers & Pages → Create → Worker**를 선택하고 이름(예: `canvas-relay`)을 정한 뒤 **Deploy**.
3. **Edit code**를 눌러 기존 코드를 모두 지우고, 이 저장소의 `relay/canvas-worker.js` 내용을 붙여넣은 뒤 **Deploy**.
4. 화면에 나온 주소(`https://canvas-relay.<이름>.workers.dev`)를 복사합니다.
5. 휴대폰 앱 → **Preferences → Canvas**에서 Canvas 주소, 액세스 토큰, **Relay address**에 위 주소를 넣고 **Connect**.

Worker는 GET 요청만, `*.instructure.com`의 `/api/v1/` 주소로만, 이 사이트(`danielc2010.github.io`)에서 온 요청만 전달하며 토큰을 저장하거나 기록하지 않습니다. 토큰은 Canvas의 *Account → Settings*에서 언제든 삭제할 수 있습니다.

## 날씨 출처

- 기상청 단기예보: 공공데이터포털 「기상청_단기예보 조회서비스」, 공공누리 제1유형(출처표시). 앱 하단에 출처를 표시합니다.
- 대체 데이터: [Open-Meteo](https://open-meteo.com) (CC BY 4.0)
