---
name: tc06-route-selector
description: TC-06 현재 실측 온도 조회 요청에서 Netlify 또는 기존 GPT Site 중 사용자가 명시한 경로만 선택하는 방법.
---

# TC-06 조회 경로 선택

- **TC-06 Netlify로 조회**, **Netlify만**, **Netlify only**: 이 플러그인의 Netlify Streamable HTTP 서버 도구 `get_tc06_temperature_netlify`를 한 번 호출한다. GPT Site 또는 그 페이지나 도구로 재시도/자동 대체하지 않는다.
- **TC-06 GPT 사이트로 조회**, **GPT Site만**: 기존 GPT Site의 독립 연결에 등록된 `get_tc06_temperature`만 호출한다. 이 플러그인의 Netlify MCP 도구를 직접 호출하지 않는다. 기존 GPT Site 서비스 자체는 원래 Netlify 최신값 API를 중계하므로 데이터 원본은 동일하지만 조회 경로는 다르다. 해당 기존 GPT Site 도구를 현재 대화에서 사용할 수 없으면 연결이 없다고 명확히 말하고, 별도 기존 페이지 https://tc06-live-temperature.romancetiger.chatgpt.site/ 를 안내한다. 자동 대체 금지.
- 경로를 지정하지 않으면 경로 선택을 안내하거나 현재 대화에서 사용자가 앞서 선택한 경로만 이용한다. 두 경로의 중복 호출, 반복 폴링, 예약 조회는 별도 요청 없이는 하지 않는다.
- 출력: 실제 호출한 경로(예: `Netlify 직접 MCP` 또는 `기존 GPT Site 중계`), 현재 온도(실측이 확인된 경우만), 원본 캡처 시각(KST), 조회 시각(KST), 판독 상태. 응답 상태가 `ok`가 아니거나 `temperature_c`가 null이면 현재 온도를 읽을 수 없다고 답한다. 마지막 값, 추정값, 기본 38도, 10분 저장 간격을 현재 측정으로 사용하지 않으며, 캡처 시각에서 지난 시간을 설명한다.
- Netlify 도구 결과에 `route`가 `netlify`가 아닌 경우 조회 실패로 표시한다. 어떤 경우에도 설비 조작, 기록 생성, 설정 수정, 수집기 명령을 실행하지 않는다.
- 스마트폰 검증 시 두 명령을 각각 따로 시도하고 실제 도구 호출 경로 및 표시된 캡처 시간을 확인한다. PC·브라우저 에뮬레이션 결과를 실제 스마트폰 성공으로 기록하지 않는다.
