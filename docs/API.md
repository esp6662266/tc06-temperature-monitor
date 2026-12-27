# 데이터 및 API 계약 v2 · 텍스트 전용

시간은 UTC ISO 8601로 저장하고 화면·CSV·보관 날짜는 Asia/Seoul 기준이다. 조회·수신은 사용자 요청대로 공개·무인증이다.

| 경로 | 역할 |
|---|---|
| POST /api/ingest | `{record}` 온도 텍스트 저장 |
| GET /api/latest | 최신 record·마지막 정상 last_good·별도 estimate·서버 시각·fresh·30일 보관 경계 |
| GET /api/history?day=YYYY-MM-DD | 해당 한국 날짜 CSV. 만료 날짜는 410 |
| GET /api/trend?day=YYYY-MM-DD&minutes=1&span=360 | 온도 봉 JSON |
| GET /api/retention | 보관 정책·최근 자동 정리 결과 |
| GET /api/audio | 410: 서버 음성 저장 종료 |

## 기록

- `id`: UUID v4. 생성 후 재전송 시 유지.
- `asset`: TC-06 고정.
- `device_id`: 영문·숫자·밑줄·하이픈 1~64자.
- `captured_at`: 사용한 프레임의 시각. `recorded_at`: 로컬 기록 생성 시각.
- `status`: 판독 상태. `value_c`: 정상은 소수점 한 자리 숫자, 비정상은 null.
- `source_clock`: 원본 영상에서 읽은 시:분:초.
- `confidence`: Tesseract 점수 0~100. 정확도 확률이나 현장 신뢰도 보장이 아니다.
- `received_at`: 서버가 추가한다.

판독 상태는 `ok`, `anchor_missing`, `ambiguous_anchor`, `occluded`, `ocr_failed`, `value_suspect`, `low_confidence`, `freshness_unverified`, `stale_source`, `source_error`, `window_missing`이다. 실제 창/캡처 예외는 현재 `source_error`로 통합한다.

정지 이미지라도 숫자를 읽었으면 GUI/진단용 `candidate_value_c`에는 나타날 수 있다. 원본 시계 진행 전에는 `freshness_unverified`, 서버 `value_c`는 null이다. v0.4.1은 시작/복구·큰 변화의 추가 확인 대기에도 `value_suspect`와 null을 사용한다. 로컬 `verification=confirm_next_source_tick`은 GUI 진단용이며 서버 기록에 포함하지 않는다.

## 저장·호환

성공 응답은 `{saved: true, id}`다. 실패 시 같은 id로 재전송한다. 한국 날짜+UUID 최초 기록을 보존하고 최신값은 캡처 시각·기록 시각·id 순서와 ETag 조건부 쓰기로 보호한다. PC 시계가 서버보다 30초 초과 앞서면 거부한다.

이전 클라이언트의 `audio_base64`, `audio_hash`, `notice_audio_base64`는 호환을 위해 무시하며 저장하지 않는다. 새 수집기는 `{record}`만 보낸다. 요청 본문 제한은 약 2MB다. 서버는 제출자의 신원이나 원본 캡처의 진위를 독립적으로 증명하지 않는다.

만료한 캡처 날짜는 HTTP 410과 `{id, discarded: "retention_expired"}`를 반환한다. 새 수집기는 id와 사유가 일치할 때만 재전송 대기를 해제하고 저장 성공과 구분해 표시한다. 다른 오류는 큐에 남긴다. 만료 이력을 다시 만들지 않는다.

## CSV 다운로드

`GET /api/history?day=YYYY-MM-DD`는 UTF-8 BOM, CRLF 행 구분과 기존 10개 열을 유지합니다. 텍스트 셀 안의 따옴표는 두 번 쓰고 줄바꿈은 인용 셀 안에 보존합니다. 스프레드시트에서 수식으로 해석할 수 있는 텍스트 앞에는 내보내기 시에만 작은따옴표를 붙입니다. 일반 CSV 파서에서는 이 보호 문자가 보일 수 있습니다. `value_c`, `confidence`의 실제 숫자는 음수도 숫자로 내보내며 null은 빈 셀입니다. 저장 원본을 변경하지 않습니다.

웹 다운로드는 날짜 범위를 서버 시각에 맞추고 HTTP 오류·연결 실패·20초 시간 초과를 페이지 안에 표시합니다. 다운로드 요청으로 홈페이지에서 이탈하지 않습니다.

## 웹 마지막 정상값·기본값·음성 (v0.5.1)

캡처 후 150초 이내 정상값만 최신 수신값으로 표시한다. 단절/판독 실패/오래된 값은 보관 범위의 마지막 정상값과 “마지막 정상값 · N분 전”을 숫자·일반·그래프 상단에 표시한다. 경과 시간은 원래 `captured_at` 기준이며 조회 시각으로 바꾸지 않는다. 정상 최신값이 돌아오면 자동 복귀한다.

`GET /api/latest`는 기존 `record`(실패 상태 포함)를 유지하고 `last_good`(실제 정상 원본 기록 또는 null)를 추가한다. 서버 `last-good` 키는 정상 업로드 때만 캡처/기록/id 순서와 ETag 조건으로 갱신한다. 첫 조회 때 키가 없으면 30일 범위의 기존 이력에서 최신 정상 원본을 복원한다. 조회로 새 측정 행을 만들지 않으며 빈 복원 결과도 메모한다. 브라우저는 정상 원본 하나를 `tc06-last-good-v1`에 보관해 API 단절/재접속에 사용하고 동일한 30일 만료를 적용한다.

유지 값은 과거 값이므로 “현재 온도” 음성을 대기하고 정상 수신 후 다음 주기에 재개한다. 정상 이력이 없거나 만료됐을 때만 기본 38도 표시·안내다. API·CSV·SQLite 측정 행과 그래프 봉을 유지 값 또는 38로 대체하지 않는다.

음성은 `/voice/*.mp3` 17개를 `/voice.js`가 Web Audio로 조합한다. 온도별 파일·OS TTS·외부 TTS 서비스는 사용하지 않는다. 0~9999.9와 음수를 읽고 소수 부분이 0이면 정수로 발음한다.

## 표시용 추정 (v0.5.2)

`GET /api/latest`의 `estimate`는 안정적인 같은 PC의 정상 기록 3~5개로 최대 120초 동안 계산한 별도 추정값 또는 null이다. 원본 `record`와 `last_good`는 그대로다. `GET /api/trend`의 `estimates`는 실패 시각까지의 근거만 사용한 별도 추정 배열이다. 실측 봉·통계·CSV는 유지한다. 조건, 응답 필드, 만료, 음성 정책은 [ESTIMATION.md](ESTIMATION.md)를 따른다.

## 30일 자동 삭제

한국 날짜 기준 오늘 포함 최근 30개 날짜만 보관한다. 10월 16일이면 9월 17일부터 보관한다. `cleanup` Scheduled Function은 매시 15분에 지난 날짜의 `records/날짜/UUID`와 이전 `audio/SHA256`, `audio/notice-stale`를 삭제한다. 알려지지 않은 키는 보존한다. 한 번에 2,000개·약 22초까지 처리하고 다음 실행에서 계속한다.

만료 `latest`와 `last-good`는 ETag 조건부 null 처리하여 동시에 들어온 새 값을 보존한다. 물리 삭제 전에도 만료 데이터 조회·재수신은 차단한다. PC SQLite 이력은 별도이며 서버 정리로 삭제되지 않는다.

`/api/retention`은 `retention_days`, `oldest_day`, `timezone`, `cleanup_schedule`, `last_cleanup`을 반환한다. `last_cleanup`에는 실행 시각, 기록/음성 삭제 수, 최신값 정리 여부(`cleared_latest`), 마지막 정상값 정리 여부(`cleared_last_good`)와 한도 도달 여부가 있다. 삭제 함수는 공개 URL로 실행할 수 없다.

## 그래프 API (v0.4)

`minutes`는 1/5/10, `span`은 60/360/1440분이다. `day`는 한국 날짜이며 생략하면 오늘이다. 미래/잘못된 날짜와 지원하지 않는 단위는 400, 보관 만료 날짜는 410이다.

오늘의 기본 종료 시각은 현재이고 과거 날짜의 기본 종료 시각은 그날 종료 자정이다. 봉 간격을 바꾸면서 같은 기간을 비교하려면 직전 응답의 `end`를 그대로 `as_of`에 전달한다. `as_of`는 선택 날짜 범위 안의 UTC ISO 시각(밀리초·`Z` 포함)이어야 하고 현재보다 늦으면 400이다. `server_now`는 이 옵션과 관계없이 현재 서버 시각이다.

응답의 `start`는 종료 시각에서 정확히 `span`만큼 역산하되 보관 시작 날짜보다 앞서지 않는다. 예를 들어 오늘 6시간 조회는 전날을 포함할 수 있다. 봉의 `time`은 한국시간 분 경계에 정렬하며 첫 봉과 마지막 봉에는 `start` 이상, `end` 미만인 기록만 들어간다.

응답 `bars`는 `time`, `open`, `high`, `low`, `close`, `count`, `invalid_count`, `complete`를 포함한다. 정상 기록이 없으면 온도 네 항목은 null이다. `complete`는 봉 종료 시각이 조회 종료 시각 이내인지 나타낸다. `samples`, `invalid_samples`, `low`, `high`, `oldest_day`도 반환한다.

실측과 실패 기록이 모두 없는 봉은 `empty_state`를 포함한다. `pending`은 진행 중이거나 예정 시각의 허용 지연 15초 이내, `scheduled`는 기록 예정 없음 또는 다음 기록이 허용 지연 내에 도착한 경우, `overdue`는 예정 시각과 허용 지연을 지난 누락, `unknown`은 기록 주기를 확인할 수 없거나 장치·주기가 바뀐 구간 또는 선택한 종료 시각이 판정에 필요한 시각보다 앞선 경우다. 기록 주기는 설정값이 아닌 해당 기록에 수집기가 보고한 값을 사용한다.

색인 `trend/YYYY-MM-DD`는 버전·날짜·이전 이력 스캔 완료 여부와 `{UUID: [캡처 epoch ms, 값 또는 null, 상태, 기록 epoch ms, device_id, 기록 주기 초 또는 null]}`를 보관한다. 오래된 색인에는 기록 주기가 없을 수 있다. ETag 조건부 병합으로 동시에 저장한 값·과거 재전송·중복 재전송을 보존한다. 최초 조회에서 이전 `records`를 한 번 병합하고, v2는 이전 색인에 장치 정보를 한 번 보강하며, 이후 조회는 경계에 따라 색인 1~3개만 읽는다. 30일 정리에 `trend/날짜`도 포함된다. 음성·이미지를 색인에 저장하지 않는다.

## 홈페이지 기록 간격 (0.7.0)

`GET /api/settings`는 `{interval_seconds,revision,updated_at}`를 반환한다. 저장 전 기본은 60초다. 설정 GET은 Netlify CDN에서 최대 60초 캐시한다. 자동 웹 조회 전용 `GET /api/latest?shared=1`의 정상 실측 응답은 최대 15초 및 150초 신선도 경계 내에서 CDN durable 캐시한다. 일반 `/api/latest`, `/api/temperature`, 저장·실패·만료 응답 및 브라우저 캐시는 기존 no-store를 유지한다. 자동 그래프 `shared=1`은 오늘 최대 15초, 과거 날짜 최대 60초(한국시간 자정 보관 경계 내)만 공유 캐시한다. 수동 조회는 `shared` 없이 실행한다.

`POST /api/settings`의 JSON은 `{interval_seconds:600,revision:현재리비전}`이다. 정수 30~3600초만 허용한다. 공개 온도 접속 정책을 유지하며 Origin이 다른 웹사이트 요청은 403, 잘못된 값은 400, 동시 변경/오래된 revision은 409, 저장소 장애는 503이다. 저장은 ETag 조건부 쓰기로 충돌을 막고 새 revision을 반환한다. 응답이 불확실하면 GET으로 설정부터 확인한다.

`/api/latest`에 `collection_settings`를 포함한다(프로세스 내 최대 60초 캐시). 0.7.0 수집기 기록의 `record_interval_seconds`, `collector_version`을 별도로 보존·반환해 서버 저장과 실제 PC 반영을 구분한다. 기존 기록/CSV 열/150초 신선도/추정/30일 정책은 유지한다. 설정은 측정 이력이 아니며 온도 데이터나 그래프 봉을 만들지 않는다.

## 외부 프로그램에서 현재 온도 조회

[`GET /api/temperature`](https://tc06-temperature-monitor.netlify.app/api/temperature)는 API 키 없이 호출할 수 있으며 다른 사이트의 브라우저에서도 요청할 수 있습니다. `temperature_c`는 정상 판독이며 캡처 후 150초 이내일 때만 섭씨 숫자입니다. 오래된 기록은 `stale`, 기록이 없으면 `no_data`, 판독에 실패하면 수집 상태 코드와 함께 온도를 `null`로 반환합니다. `captured_at`과 `observed_at`은 UTC입니다.

- [텍스트 응답](https://tc06-temperature-monitor.netlify.app/api/temperature?format=text)
- [OpenAPI 스키마](https://tc06-temperature-monitor.netlify.app/temperature-openapi.json)
