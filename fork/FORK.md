# Impeccable 개인 fork 운영

이 checkout의 작업 브랜치는 `custom`이다. 원본 작업 규칙은 [AGENTS.md](../AGENTS.md), 개인 변경 내역과 재현 방법은 [CHANGES.md](CHANGES.md)에 둔다.

| 구분 | 용도 |
| --- | --- |
| `upstream` | https://github.com/pbakaus/impeccable.git |
| `origin` | https://github.com/kanggihoo/impeccable.git |
| `main` | `upstream/main`을 fast-forward로 따라간다. |
| `custom` | 개인 변경을 모으고 `origin/custom`에 보관한다. |

새 checkout은 `git clone --branch custom https://github.com/kanggihoo/impeccable.git`으로 받고 아래 초기 설정을 한 번 실행한다. 기존 checkout에서는 `git remote -v`와 `git branch -vv`부터 확인한다.

```sh
git remote add upstream https://github.com/pbakaus/impeccable.git
git fetch upstream main
git branch --track main upstream/main
git config remote.pushDefault origin
```

## 개발 및 검증

- Live UI의 원본은 `skill/scripts/live-browser.js`다. Live server가 `IMPECCABLE_SKILL_DIR`에서 script를 읽으므로 이 checkout의 launcher를 사용한다. 브라우저에서 이미 불러온 UI는 새로고침해야 갱신된다.
- `bun install --frozen-lockfile` 후 `bun run build`를 실행한다. `dist/universal`에 도구별 출력이 생긴다. 루트의 `.agents/`, `.claude/`, `plugin/`은 upstream 배포본이다. 개발 중에는 `build:release`로 덮어쓰지 않는다.
- `ENGINE_VERSION`과 같은 engine을 사용한다. JS 변경은 `bun run test`와 `bun run test:live-e2e`로 검증한다. 필요하면 `bun run fetch:engine`과 `npx playwright install chromium`을 먼저 실행한다. Rust 변경 검증은 루트 지침을 따른다.
- Live는 앱에 script를 삽입한다. 실험은 앱의 임시 사본에서 하고 앱 데이터, 세션 토큰, 캡처는 커밋하지 않는다. 전역 Claude와 Codex 설치는 독립적으로 유지한다. hook은 추가하지 않는다.

## 원본 갱신

작업을 커밋하고 `git status --short`가 비었는지 확인한다.

```sh
git fetch upstream main
git switch main
git merge --ff-only upstream/main
git switch custom
git merge main
```

충돌이 있으면 [CHANGES.md](CHANGES.md)의 동작을 기준으로 병합한다. 특히 Live의 이벤트 형식과 script 로딩 경로, engine pin 변경을 확인한다. 위 검증을 마친 다음 개인 fork에 반영할 때는 `git push origin main custom`을 사용한다. upstream에 PR을 만들거나 release를 발행하는 절차는 없다.

## 전역 설치를 유지한 채 실행하기

fork 루트에서 다음과 같이 빌드한다. 같은 터미널에서 환경 변수를 유지한다.

```sh
export FORK_DIR="$PWD"
export IMPECCABLE_HOME="$(mktemp -d)"
export IMPECCABLE_CREDENTIAL_STORE=file
bun run build
bun run fetch:engine
npx playwright install chromium
node --test fork/review.test.mjs
```

실행 중인 dev 서버의 **앱 사본 루트**에서 아래 명령을 쓴다. 첫 줄은 해당 사본에서 Codex와 Claude의 skill로도 사용할 때만 필요하다. 대상에 다른 설치가 있으면 덮어쓰지 않는다.

```sh
"$FORK_DIR/skill/scripts/impeccable" link --source="$FORK_DIR" --providers=claude,codex --yes
"$FORK_DIR/skill/scripts/impeccable" live --allow-missing-context --dev-url --auto-config
```

출력의 `devUrl`로 접속한다. 화면에서 [Review 절차](CHANGES.md)를 따른다. CLI에서 전송 내용을 직접 점검할 경우 같은 앱 경로에서 `"$FORK_DIR/skill/scripts/impeccable" live-poll`을 호출한다. 이 명령은 한 이벤트를 소비하므로 에이전트의 poll과 동시에 실행하지 않는다. 수신 확인만 했다면 `"$FORK_DIR/skill/scripts/impeccable" live-poll --reply EVENT_ID steer_done "전송 확인. 코드 변경 없음."`으로 응답한다. 세션을 마치면 `"$FORK_DIR/skill/scripts/impeccable" live-server stop`으로 정리한다.

## macOS에서 테스트를 재현할 때

2026-12-17에 확인한 환경은 Apple Silicon과 Node 24다. Node 26에서는 `live-agent-target`의 일부 시간 제한 테스트가 실패했다. 테스트용 shell이 보호 경로가 들어간 PATH를 지우면 Node를 찾지 못한다. 아래 예시에서 `NODE_BIN`은 Node 24 실행 파일이 들어 있는 폴더다. Bun으로 설치한 로컬 의존성과 저장소 루트에서 실행한다.

```sh
NODE_BIN="$(dirname "$(command -v node)")"
(
  export PATH="$NODE_BIN:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
  node --version
  export IMPECCABLE_CREDENTIAL_STORE=file
  export IMPECCABLE_BIN="$PWD/target/release/impeccable"
  cargo build --release -p impeccable
  unset IMPECCABLE_HOME
  node scripts/run-tests.mjs oracle
  node scripts/run-tests.mjs live
  node --test fork/review.test.mjs
)
```

- 배포된 engine과 개발 브랜치의 동작이 다를 수 있어 oracle은 같은 checkout에서 빌드한 binary로 검증한다. 위 `unset`은 subshell 안에서만 적용된다. Live 실험에 쓰던 `IMPECCABLE_HOME`을 그대로 넘기면 macOS Loop 검사 두 건이 fixture의 가상 홈을 찾지 못했다.
- 확장 검증은 `bunx puppeteer browsers install chrome`으로 해당 버전의 브라우저를 준비한다. 병렬 실행 중 두 Loop 테스트가 정해진 시간 안에 끝나지 않아 `node --test --test-concurrency=1 tests/extension-*.test.mjs`로 같은 테스트를 순차 검증했다.
- `bun run test:live-e2e` 전체 실행 전에 React 경로만 빨리 확인할 때는 `IMPECCABLE_E2E_ONLY=vite8-react-plain bun run test:live-e2e`를 쓴다. 이 테스트는 가짜 에이전트가 임시 앱을 고치며 실제 브라우저에서 결과를 확인한다.
