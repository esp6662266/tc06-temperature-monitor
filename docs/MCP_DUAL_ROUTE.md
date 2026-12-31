# TC-06 두 조회 경로 · v0.1 개발 검증

사용자가 직접 선택하는 두 경로를 유지한다. 기존 GPT Site, Netlify 운영 서버 및 수집기와 서버 기록 간격은 삭제하거나 변경하지 않는다. 이번 신규 코드의 배포 전에는 Netlify MCP URL이 아직 실제 서비스되지 않는다.

| 사용자 명령 | 호출 대상 | 구분 |
| --- | --- | --- |
| `TC-06 Netlify로 조회` | 기존 Netlify 사이트의 새 `/mcp`, `get_tc06_temperature_netlify` | GPT Site를 거치지 않음 |
| `TC-06 GPT 사이트로 조회` | 기존 공개 페이지 `https://tc06-live-temperature.romancetiger.chatgpt.site/`, 기존 Site MCP `/mcp`의 `get_tc06_temperature` | 기존 Site가 Netlify JSON API를 중계함 |

GPT Site 기존 로컬 코드 `tc06-live/app/mcp/route.ts`, `app/temperature.ts`에서 위 도구 및 고정 Netlify 원본 URL을 확인했다. 인증 없이 기존 `/mcp`를 직접 호출하면 HTTP 401이다. Site 제공 연결을 별도로 이용해야 한다. GPT Site 쪽을 건드리지 않으며, 두 경로는 도구 호출 명칭 및 결과로 구분한다. 기존 연결 미설치·접근 불가이면 GPT Site 사용 불가를 안내한다. **지정 경로에서 실패할 경우 다른 경로로 자동 대체하지 않는다.**

## 새 Netlify MCP

- 공개 최신 온도 API보다 좁은 범위: `asset`, 현재 실측값 또는 `null`, 상태, 실제 캡처 시각, 조회 시각, 선택 경로, 고정 출처 URL만 제공. 환경변수, 계정, 센서 기록 목록, ingest, 설정, 업데이트, 기타 도구 없음.
- 기존 `/api/temperature`와 공통 `readLatestTemperature` projection. Netlify Blob `latest` 한 번 읽고 단절 시 한 번만 재시도. 쓰기·기록 복구·과거 검색·마지막 정상값 인덱스 초기화·새 저장공간·외부 HTTP 프록시·자동 폴링 없음. 150초 신선도와 KST 30일 보관 경계는 기존대로 지킨다. 신선하지 않거나 실패한 값을 현재값으로 표시하지 않는다.
- 기존 공개·무인증 TC-06 조회 정책을 준수한다. MCP는 동일하게 이미 공개된 현재 실측값만 제공하며 새 민감 데이터는 내보내지 않는다. 16KiB/단일 메시지 제한, POST만, 외부 브라우저 Origin 차단, Netlify 플랫폼 제한 30요청/60초(IP·도메인별). 네트워크에 접근할 수 있는 호출자와 동일 주소의 기존 공개 API가 존재하며, 무사용 요금·무제한을 보장하는 것은 아니다. 플랫폼에 실제 제한이 적용되는지 배포 전후에 확인한다.
- 공식 MCP SDK, Streamable HTTP, stateless JSON response. 2025-11-25/2025-06-18/2025-03-26 discovery, 표준 initialize/tools/list/tools/call. 별도 사용자 상태 및 데이터베이스 없음.
- 운영 데이터 없이 `npm test`와 로컬 HTTP 실제 SDK client로 검증. 기존 웹/API 및 Windows 수집 주기 회귀 검증과 구분한다. 새 MCP 요청만 추가되며 Windows 환경·10분 설정은 수정하지 않는다.

## 배포 및 연결 승인 후 실제 확인

1. 브랜치에서 `npm ci && npm test && npm run test:web`. 운영·미리보기는 저장소를 공유할 수 있으므로 **시험 온도를 서버에 보내지 않는다**. 변경 전 운영 URL/수집 주기/최근 데이터의 조회 결과만 기록한다.
2. 기존 Site ID `67ba3ef2-67cd-4fdb-afdb-bd303748108c`에서 승인받은 미리보기 배포만 한다. 새 배포가 요금제 사용량에 영향을 줄 수 있다. 미리보기 URL의 `/mcp`에서 POST `initialize`, `tools/list`, `tools/call`을 실제로 호출한다. GET/타 도구/임의 인자 차단 확인. 운영 사이트, 데이터, 설정에는 변경 금지. 조회 결과가 없으면 그것을 그대로 성공/실패로 분리해 기록한다.
3. 실제 검증된 MCP 주소를 대상으로 `node scripts/package-mcp-plugin.mjs https://<검증된-사이트>.netlify.app/mcp /tmp/tc06-route-selector.zip`. 패키지 내부 `plugin.json`, `mcp.json`, skill, 로고만 확인한다. 아직 검증되지 않은 URL로 설치하지 않는다. 비공개 개인 플러그인으로 연결한다(신규 GPT Site 생성 필요 없음). 기존 Site의 canonical 도구를 별도로 유지한다.
4. 스마트폰 ChatGPT(Dots)에서 본인이 두 명령을 각각 실제 호출한다. **Netlify만** 선택 시 GPT Site를 호출하지 않았음을 도구명/route로 확인. 두 경로의 캡처·조회 시각과 상태를 비교하되, 사이에 새 수집이 있으면 그 차이를 표시한다. PC나 모바일 화면 크기 에뮬레이션은 실기기 성공이 아니다. 아직 미검증이면 상태를 미확인으로 기록한다.
5. 사용자 확인 이후 필요 시 별도 운영 배포/정식 연결을 진행한다. GPT Site 제거는 이 단계의 범위 밖이다. 새 Netlify MCP가 스마트폰에서 정상 동작함을 확인하고 사용자 요청을 받은 뒤에만 다음 버전에서 제거를 검토한다.
