# 개인 변경 기록

## 시작점

2026-12-17에 upstream `476a2f7f3`에서 `custom`을 분기했다. engine은 `0.1.51`이다. 원본 상태에서 `bun run build`를 확인했다.

## R1 · Detect 결과와 위치 연결

Live 하단에서 Detect를 누르면 원래 viewport 위에 검토 패널이 열린다. 검사기가 보낸 요소별 그룹 안에서 규칙 이름, severity, 원문 근거와 설명을 확인한다. 위치를 누르면 detector의 spotlight가 켜지고 다시 누르면 꺼진다. 가려진 곳은 패널을 반대편으로 옮겨 확인한다.

`skill/scripts/live-browser.js`만 변경했다. 검사 규칙과 engine은 유지한다. `body` 및 페이지 단위 결과는 개별 위치 미확인으로 남긴다. 숨겨진 요소, 후보가 여러 개인 selector, 찾지 못한 대상도 임의로 강조하지 않는다.

`IMPECCABLE_BIN`을 지정한 뒤 `node --test fork/review.test.mjs`로 실제 Chromium, live-server와 detector를 검증한다.
