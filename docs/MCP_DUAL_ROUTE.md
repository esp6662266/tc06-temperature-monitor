# TC-06 조회 경로 전환 기록

> **현재 v0.2 정책: Netlify 직접 조회만 유지.** 사용자 요청으로 기존 GPT Site가 삭제되었으며, 아래 v0.1 구간은 과거 검증 기록이다. 더 이상 기존 Site 접속이나 경로 선택을 권장하지 않는다. 현재 운영 방식과 남은 검증은 첫 절을 참조한다.

## v0.2 Netlify 전용 (현재 개발)

- 일반적으로 `TC-06 온도 확인해줘`라고 요청하면 Netlify의 `get_tc06_temperature_netlify`만 1회 호출한다. 별도의 경로 선택/중복 조회/자동 대체는 없다.
- 현재 온도는 상태가 정상이고 원래 캡처 시각이 150초 신선도 범위 내인 경우에만 제공한다. 그 외에는 `temperature_c:null`과 정확한 상태를 반환한다.
- 현재 실패/지연 시 기존 public API와 같은 `last_good_c`, `last_good_at` 필드를 별도 제공한다. 이는 과거 실측값이며 현재 온도가 아니다. 원래의 시각·30일 보관·미래시각 검증을 유지한다. 기존 `latest`/`last-good` 두 키만 읽고, 이력 검색·백필·쓰기·설정 조회·자동 폴링을 추가하지 않는다. 현재 정상이면 마지막 정상값으로 동일 최신 레코드를 사용하고 추가 Blob 조회는 하지 않는다.
- 기존 개인 플러그인 ID를 보존하여 v0.2.0으로 업데이트한다. 새 플러그인이나 GPT Site를 만들지 않는다. 운영 Netlify 사이트·Windows 수집기·기록 간격·서버 데이터는 유지한다. 개발 미리보기와 실제 운영 배포를 구분한다.
- 스마트폰 성공은 실제 단말에서 호출한 증거가 있는 경우에만 기록한다.

## 배포 및 검증 절차

1. 개발 브랜치에서 `npm ci && npm test && npm run test:web` 진행. 운영 및 Deploy Preview 저장소는 공유될 수 있으므로 운영 시험 온도 입력 금지.
2. 승인된 미리보기만 기존 Netlify Site ID `67ba3ef2-67cd-4fdb-afdb-bd303748108c`에 배포한다. `--prod` 사용 금지. Free Legacy 사용량을 악화시키지 않도록 반복 배포·호출하지 않는다.
3. 실제 미리보기 URL의 `/mcp`에서 initialize/tools/list 및 1회의 읽기 도구를 확인한다. 쓰기, 다른 주소 조회, 배열·대용량 요청 거부 및 30요청/60초/IP·도메인별 플랫폼 rateLimit을 유지한다. 429 폭주 시험은 하지 않는다. MCP는 공식 SDK의 stateless Streamable HTTP이고 기존 공개 온도 API보다 좁은 데이터만 제공한다.
4. 검증된 실제 Netlify MCP URL로 `node scripts/package-mcp-plugin.mjs https://<검증된-사이트>.netlify.app/mcp /tmp/tc06-route-selector.zip`을 실행한다. 기존 비공개 개인 플러그인 ID의 동일 소유권·이름(내부 manifest name)으로 업데이트하고, 설치 도구/실제 사용자 호출 여부를 따로 확인한다.
5. 새 코드의 운영 배포는 별도의 명시적 승인 및 운영 검증 후 진행한다. 현 개발 미리보기는 실제 운영 배포와 다르며 오래된 미리보기 URL은 영구 보장되지 않는다. 실제 운전 온도/계정 정보는 Git에 남기지 않는다.

## v0.1 종료 기록

- 2026-12-31 개발 소스 `5a2ccb4a745ca871539071e82dbd3c0df7343bdd`, 85/85 API 및 70/70 웹 테스트 통과. 실제 Netlify draft deploy `6b3626f35d6f216056b7df23`에서 SDK 조회와 stale/null 검증 완료. 공개 운영 deploy `6b310976f64ccdd0fcb88bb3`는 유지했다.
- 같은 시기 개인 비공개 플러그인 v0.1.0 연결과 Netlify 읽기 도구의 실제 호출(현재 실측값 null, stale)이 확인되었다. 사용자 요청에 따라 이전 GPT Site를 영구 삭제했고, 현재는 Netlify 직접 경로만 사용한다. 예전 경로의 URL이나 사용 안내는 유지하지 않는다. 세부 과거 검증은 Git 커밋 `25368f3`에 남아 있다.

## v0.2 검증 완료 (2026-12-31)

- 개발 브랜치 코드 커밋 `302fef088c3924c13dc768d5faaf37edffb56dfb`; API 86/86, 웹 70/70 통과. 신규 테스트는 현재 실패/null, 마지막 정상값의 원래 시각과 30일 제한·미래 시각·invalid 데이터 거부, 추가 읽기 횟수를 검증한다.
- 기존 Free Legacy 사이트 신규 draft deploy `6b362a247d0d28777aa10b4e` (`https://6b362a247d0d28777aa10b4e--tc06-temperature-monitor.netlify.app/mcp`). 실제 SDK initialize/list/read 한 번 성공. stale/null 현재값과 별도 날짜의 마지막 정상값이 모두 정확한 원래 시간 필드로 반환되었다. 운전값은 이 문서에 기록하지 않는다. 기존 공개 운영 배포 ID `6b310976f64ccdd0fcb88bb3` 전후 일치. 운영 DB나 Windows 설정 변경 없음.
- 기존 개인 비공개 플러그인을 v0.2.0으로 업데이트했고, 유지된 로고/내부 식별자·기존 USER/PRIVATE 범위·portable/compat MCP 설정·단일 조회 프롬프트·새 버전·기존 사이트 안내 제거를 계정에서 다시 읽어 확인했다. 현재 사용 중인 대화는 기존 release의 도구를 유지할 수 있어 새 release 선택 또는 재연결 후 호출이 필요하다. 실제 운영 URL 배포나 스마트폰 기기 검증은 아직 수행하지 않았다.
