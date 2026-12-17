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
