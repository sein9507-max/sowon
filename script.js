/* 소원저장소 — 대본 만들기 · 완성대본목록
 * 대본 규칙: 인기 릴스 대본 76편 분석(레퍼런스_인기대본_문장구조_v2) + 2026-10-06 재검증
 * Claude 호출: 대본·다듬기 = Claude Fable 5.1, 후킹 후보 = Claude Sonnet 5.5, 메모→주제 = Claude Haiku 4.5
 * 완성 대본은 GitHub 비공개 저장소의 <아이디어뇌>/대본/<YYYY-MM>.json 에 쌓는다(아이디어와 같은 열쇠).
 * Claude 열쇠는 이 기기의 localStorage 에만 둔다. api.anthropic.com 외에는 보내지 않는다.
 * 열쇠가 없으면(1.6.0부터 기본) 요청을 <아이디어뇌>/맥북요청/<id>.json 에 넣고 맥북 도구/소원_맥북답변.py 가 claude(구독)로 답을 써 준다.
 * 이 파일은 _design/script_src.js 에서 만들어진다 — 고칠 때는 그 파일을 고치고 _design/build_script.py 를 돌린다. */
import Anthropic from './vendor/anthropic-sdk.mjs';

const M_BEST = 'claude-fable-5-1';
const M_MID = 'claude-sonnet-5-5';
const M_QUICK = 'claude-haiku-4-5';
const FIRST_MONTH = '2026-10';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 무시 */ } },
};
const pad = (n) => String(n).padStart(2, '0');
const SW = window.sowon;   // app.js 가 열어 둔 다리
const toast = (m) => SW.toast(m);
const localISO = (d = new Date()) => SW.isoLocal(d);
const today = () => localISO().slice(0, 10);
function fmtDate(at) { if (!at) return ''; return `${Number(at.slice(5, 7))}/${Number(at.slice(8, 10))} ${at.slice(11, 16)}`; }

// ── 대본 규칙 v2 (2026-10-06 저녁) ─────────────────────────
// v1 문제: ① 대강 대본을 '재료'로만 보고 통째로 다시 씀 ② 레퍼런스는 3편을 한 줄로 뭉개 넣고 규칙이 90%
// ③ "확인한 숫자만 쓸 수 있다"가 대강 대본 속 숫자까지 지움 ④ JSON 조각으로 쓰게 해서 말 흐름이 끊김
// v2: 원문 34편을 그대로 레퍼런스로 넣고, 대강 대본 우선, 원문과 같은 '슬롯) 문장 ( 화면 )' 글로 받고, 두 버전(살림/레퍼런스식)을 낸다.
const STRUCTS = {
  "문제해결형": { slots: ["후킹","베네핏 - 주제","공감유도 or 문제점 제시","문제해결","포모형성 or 혜택 강조","CTA"] },
  "혜택강조형": { slots: ["후킹","주제 - 베네핏","혜택나열","포모형성 or 혜택 강조","CTA"] },
  "n가지형":   { slots: ["후킹","베네핏 - 주제 + n가지","문제점 제시","첫 번째","두 번째","세 번째","CTA"] },
  // 2026-10-16 1분미만(@1분미만, 구독 264만) 상위 16편 학습 — 지목 후킹 → 우리 보통 → 통념 뒤집기 → 재후킹 → 단계 시연 → 하나 더 → CTA
  "통념반전형": { slots: ["후킹","공감유도","통념 → 반전","핵심(재후킹)","방법(단계별)","하나 더","CTA"] }
};
const HOOKS = [
  ["금액 제시", "[대상]은 [금액] 받아가세요!!", "2030은 6월에 3천만 원 받아가세요!!"],
  ["부정·경고", "아직도 ○○ 하시는 거 아니시죠?", "아직도 카카오뱅크·토스만 쓰시는 거 아니시죠?"],
  ["뉴스·속보", "○○ 한 번 더 열린대요!!", "19% 적금 놓친 분들, 한 번 더 열린대요!!"],
  ["조건 제시", "[조건]이라면 무조건 ○○하세요", "연봉 5천만 원 이하면 무조건 신청하세요!"],
  ["질문·호기심", "○○만 하면 나라에서 ○○까지?", "50만 원씩만 저축하면 나라에서 4천만 원까지?"],
  ["마감 압박", "두 달 뒤면 사라진대요", "일하면서 낸 세금, 두 달 뒤면 소멸된대요"],
  ["선언·단정", "그냥 딱 정해드릴게요", "미국 주식 그냥 딱 정해드릴게요"],
  ["가림말 지시형", "[대상]은 이거 무조건 ○○하세요!", "체크카드는 제발 이거 쓰세요!"],
  ["부자 따라가기", "상위 1%는 전부 이걸로 갈아타고 있대요", "상위 1% 부자들은 전부 이걸로 갈아타고 있대요!"],
  ["위로·반전", "○○라고 슬퍼하지 마세요! 그거 아직 ○○ 아니에요", "주식 파란불이라고 슬퍼하지 마세요! 그거 아직 내 돈 아니에요."],
  ["시즌 알림", "[시기]엔 [대상] ○○ 싹 다 챙기세요!!", "10월엔 2030 지원금 싹 다 챙기세요!!"],
  ["1인칭 사례", "저 ○○ ○○만 원 받을 수 있대요!!", "저 연말정산 374만 원 받을 수 있대요!!"],
  ["지목 경고", "지금 이거 있으면 절대 ○○하지 마세요", "청약통장 있으면 지금 절대 해지하지 마세요!"],
  ["둘 중 하나", "둘 중 뭐가 ○○일까요? 바로 이거예요", "통장 두 개 중에 이자 더 주는 건? 바로 이거예요"],
  ["생활 질문", "○○하면 할 거예요, 안 할 거예요?", "은행에서 이 전화 오면 받을 거예요, 안 받을 거예요?"]
];
const TONES = {
  "보보스식 요체": "레퍼런스 대본 그대로의 친근한 존댓말. 시키고(~세요) 이유 대고(~거든요) 확인하고(~잖아요, ~죠?) 전해 듣는(~대요) 말끝을 섞는다.",
  "민팀장 리듬 요체": "명사로 끊고 !!를 붙이는 짧은 끊어 치기(\"12월 청년혜택 탑 5!\"), 딱 N가지, 칸마다 ~거든요. 말끝은 존댓말로."
};
const LENS = {
  "보통 (6문장·약 200자)": "레퍼런스 평균 정도(6문장 안팎, 200자 안팎)",
  "짧게 (5문장·약 160자)": "레퍼런스 짧은 편(5문장, 160자 안팎)",
  "길게 (7~8문장·약 260자)": "레퍼런스 긴 편(7~8문장, 260자 안팎)"
};
const KINDS = ["대본","블로그","경험","주제","링크","기타"];
const STATUSES = ["초안","촬영완료","업로드완료"];
// 검사표에서만 쓰는 목록(프롬프트에 길게 늘어놓지 않는다)
const BANNED = ["핵심이에요","핵심은","핵심 포인트","결론부터","결론적으로","요약하면","정리하면","한마디로","다시 말해","즉,","주목할 점","이처럼","또한","이를 통해","이러한","따라서","그러므로","한편","매우","굉장히","정말로","놀랍게도","흥미롭게도","궁극적으로","전반적으로","할 필요가 있","것입니다","알아보겠","살펴보","다양한","효과적인","중요한 역할","나머진 자료","자료에서 공개","여러분"];

// 인기 릴스 대본 1~34편(요체) 원문 — 레퍼런스_대본원문/대본_문단구분_1-34.md 에서 뽑음. 빈 ( )는 지움
const REFS = [{"n": 1, "title": "1억 모으는 치트키 통장 TOP 3", "structure": "n가지형", "text": "후킹) 1억 모으고 싶다면 이 세 개는 무조건 만드세요!\n베네핏 - 주제 + n가지) 월급 2~300만 원 직장인, 2년 만에 1억 모으는 통장 TOP 3\n문제점 제시) 내 돈 어디에 두느냐에 따라서 속도가 5배 이상 차이 나서, 토스나 카카오뱅크 같이 이자 낮은 곳에 넣어두면 절대 안 되고,\n첫 번째) 월급은 이자 10배 쌓이는 통장으로,\n두 번째) 비상금은 하루만 도둑 8% 주는 통장으로,\n세 번째) 투자는 세금 400만 원 아끼는 통장으로 하면 되는데,\nCTA) 제가 자세한 내용 정리해놨으니까 저를 팔로우하고 댓글에 '3' 적어주세요."}, {"n": 2, "title": "11월 청년 혜택 TOP 7 (5000만 원 지원)", "structure": "혜택강조형", "text": "후킹) 2030은 이거 무조건 받아가세요!\n주제 - 베네핏) 2025년 11월 5000만 원 청년 혜택 TOP 7\n혜택나열) 올해 체크카드 한 번이라도 썼다면? 그럼 30만 원 돌려받을 수 있어요. 심지어 헬스장, 필라테스 비용 300만 원까지 지원받을 수 있고, 콘서트/뮤지컬/영화 예매권 15만 원, 월세 학자금 혜택까지,\nCTA) 꿀혜택 TOP 7 정리해놨으니까 저를 팔로우하고 댓글에 '7' 남기고 받아가세요."}, {"n": 3, "title": "S&P 500 똑똑하게 사는 꿀팁", "structure": "문제해결형", "text": "후킹) S&P 500 아무거나 사는 거 아니시죠?\n베네핏 - 주제) S&P 500 똑똑하게 사는 꿀팁\n공감유도 or 문제점 제시) S&P 500 검색하면 엄청 많이 나오는데 아무거나 사면 똑같이 투자해도 나만 수백만 원 손해 볼 수 있어요.\n문제해결) 수익률, 추적오차율, 배당 규모 이렇게 네 가지 지주 두고 구매하시면 되는데, 가장 똑똑하게 사는 방법부터 S&P 500 베스트 원까지 싹 다 정리해놨으니까\ncta(무료자료)) 저를 팔로우하고 댓글에 '500' 남겨주세요."}, {"n": 4, "title": "연말정산 374만 원 환급 꿀팁", "structure": "문제해결형", "text": "후킹) 저 연말정산 374만 원 받을 수 있대요!!\n베네핏 - 주제) 월급 한 번 더 생기는 연말정산 REAL 꿀팁\n공감유도 or 문제점 제시) 연말정산 세법은 매년 바뀌고, 공제 항목은 모가 뭔지도 또 너무 복잡하고, 일일이 환급받는 법 찾아보기 번거롭잖아요?\n문제해결) 근데 진짜 쉬운 방법 제가 가져왔습니다!! 카카오톡만 있다면 누구나! + 간편 인증, 연말정산 예상액을 1분 만에 확인 가능하고, 게다가 환급금 최대한으로 높일 수 있는 구체적인 방법까지 싹 다 알려줘서, 그냥 그대로 따라하기만 해도 한 달 월급 뚝-딱! 이에요. 저는 이렇게 따라하면 최대 374만 원까지 환급받을 수 있다네요?\ncta(무료자료)) 여러분도 돈 전부 챙겨가시라고 꿀팁 싹 다 정리해놨으니까, 댓글에 '연말정산' 달고 요 계산기 링크랑 정리본 바로 받아가세요."}, {"n": 5, "title": "환율 폭등 시기 당장 사야 할 자산 TOP 3", "structure": "문제해결형", "text": "후킹) 상위 1% 부자들은 전부 이걸로 갈아타고 있대요!\n베네핏 - 주제) 환율 폭등 시기 지금 당장 사야 할 자산 TOP 3\n공감유도 or 문제점 제시) 환율이 1400원을 넘어서 1500원을 가고 있는데 지금 가만히 있으면 아무것도 안 했는데 내 돈 30% 사라지는 충격적인 상황이 닥칠 수 있어요.\n문제해결) 하지만 준비만 잘하면 부자 될 기회가 오기도 한 거라 지금 당장 사야 할 자산 TOP 3 정리해놨으니까\ncta(무료자료)) 저를 팔로우하고 댓글에 '3' 적어주세요."}, {"n": 6, "title": "12월 마지막 정부 지원금 3000만 원 총정리", "structure": "혜택강조형", "text": "후킹) 12월 마지막 지원금 얼른 받아가세요!\n주제 - 베네핏) 3000만 원 받는 정부 지원금 총정리\n혜택나열) 12월 연말이라 정부에서 남은 예산을 싹 다 푼다고 해요!! 이번 겨울 따뜻하게 보내라고 주는 감기 조심하세요 여러분 ☃️ 난방비 지원금 70만 원부터 회사만 다니면 받는 480만 원 지원금 말고도 일곱 가지나 더 있는데,\n포모형성 or 혜택 강조) 예산 얼마 안 남은 것도 있으니 얼른 받아가야겠죠?\nCTA) 제가 싹 다 정리해놨으니까 저를 팔로우하고 댓글에 '12' 적어주세요."}, {"n": 7, "title": "4000만 원 만드는 정부지원통장", "structure": "문제해결형", "text": "후킹) 50만 원씩만 저축하면 나라에서 4000만 원까지?\n베네핏 - 주제) 이자 15% 통장, 50 → 4000만 원 빠르게 알려드릴게요\n공감유도 or 문제점 제시) 돈 나갈 곳은 많고 저축하기는 힘들잖아요?\n문제해결) 그래서 나라에서 50만 원씩만 저축하면 4000만 원을 만들어주는데, 나이랑 소득 제한 또 없어서 빨리 마감될 수 있어요.\ncta(무료자료)) 작용 요건이랑 방법 다 정리해놨으니까 댓글에 '1' 남겨주세요."}, {"n": 8, "title": "수백만 원 아끼는 증권사 갈아타기 꿀팁", "structure": "문제해결형", "text": "후킹) 증권사 아무거나 쓰지 마세요!\n베네핏 - 주제) 증권사 바꾸고 수백만 원 아끼는 꿀팁 바로 알려드릴게요\n공감유도 or 문제점 제시) 증권사 유명하다고 아무거나 쓰면 최소 수십에서 수백만 원은 더 나갈 수 있어서\n문제해결) 수수료 이벤트, 주식 계산 방식을 알아보고 선택해야 하는데, 요즘 증권사끼리 경쟁한다고 갈아타기만 해도 혜택을 주더라고요. 일곱 개 증권사 싹 다 비교해 놓고 베스트 1까지 상장해놨는데,\ncta(무료자료)) 팔로우하고 댓글에 '1' 적어주시면 바로 보내드릴게요."}, {"n": 9, "title": "2026년 더 늘어난 청년 혜택 총정리", "structure": "혜택강조형", "text": "후킹) 새해엔 2000만 원 무조건 받아가세요!\n주제 - 베네핏) 2026년 더 늘어난 청년혜택 총정리\n혜택나열) 올해에는 나라에서 더 많은 돈을 뿌릴 예정인데, 이자 17% 주는 목돈 통장부터 교통비 100% 돌려주는 교통카드, 취업하면 주는 축하금 700만 원에 상시 월세 지원 혜택까지 올해 5000만 원은 받을 수 있겠더라고요.\n포모형성 or 혜택 강조) 안 놓치고 신청하려면 미리 저장해둬야겠죠?\nCTA) 자세하게 정리해놨으니 댓글에 '1' 적어주세요."}, {"n": 10, "title": "이자 8% 주는 파킹통장 추천", "structure": "문제해결형", "text": "후킹) 아직도 카카오뱅크, 토스만 쓰시는 거 아니시죠?\n베네핏 - 주제) 이자 8% 주는 파킹통장으로 싹 갈아타세요\n공감유도 or 문제점 제시) 일반 통장에 돈 넣어두면 돈 거의 못 받는데,\n문제해결) 파킹통장은 하루만 넣어둬도 이자를 8%나 줘서 몇만 원씩 들어와요. 언제든지 꺼내 쓸 수도 있고 1억까지는 예금자보호되니까 안심하고 넣으셔도 되는데, 그럴 걸로 가장 높은 이자 받는 통장 제가 꼼꼼하게 정리해놨으니까\ncta(무료자료)) 저를 팔로우하고 댓글에 '파킹' 적어주세요."}, {"n": 11, "title": "2026년 가장 핫한 체크카드 TOP5", "structure": "혜택강조형", "text": "후킹) 체크카드는 제발 이거 쓰세요!\n주제 - 베네핏) 2026년 가장 핫한 체크카드 TOP5\n혜택나열) 요즘 체크카드는 신용카드보다 혜택이 훨씬 좋은데, OTT 50% 할인에, 온라인 쇼핑, 카페, 배달 30% 할인, 3만 5천 원 캐시백까지 되는데, 신용카드보다 소득공제도 2배 높아서 이거 안 쓰면 진짜 손해예요.\n포모형성 or 혜택 강조) 혜택이 너무 좋아서 언제 단종될지 모르니까,\nCTA) 댓글에 '체크' 적고 빨리 받아 가세요."}, {"n": 12, "title": "전월세 지원받는 자취 지원 TOP5", "structure": "혜택강조형", "text": "후킹) 아직도 내 돈으로 자취하는 거 아니시죠?\n주제 - 베네핏) 전월세 지원받는 자취 지원 TOP5\n혜택나열) 내년에도 전월세값이 더 오를 예정이라, 무조건 나라 돈으로 자취해야 되는데, 2026년엔 혜택이 더 늘어난대요. 보증금 1억 지원부터 집주인에게 못 받은 보증금까지 지원해 주고, 상시 월세 지원 혜택까지\nCTA) 올해 꼭 챙겨야 하는 혜택 자세하게 정리해 놨으니까, 댓글에 '자취' 적어 주세요."}, {"n": 13, "title": "S&P500 이제 그만 사야 돼요!", "structure": "n가지형", "text": "후킹) S&P500 이제 그만 사야 돼요!\n베네핏 - 주제 + n가지) S&P500보다 2배 수익난 ETF TOP5\n첫 번째) SPMO, S&P500 중에서도 최근 1년 수익률 상위 100개 종목만 남겨서, 주식 오를 때 주식을 사면 더 벌 수 있어요.\n두 번째) SMH, 엔비디아 등 AI/반도체 탑티어만 골라 담아서, 성장이 미쳤고.\n세 번째) GLDM, 금값 역대급으로 오른 수익 다 가져가는 거라 요즘 엄청 핫한데.\nCTA) 이외에도 S&P500보다 수익 내는 ETF들 싹 다 정리해 놨으니까, 댓글에 '5' 남겨 주세요. 팔로우 필수."}, {"n": 14, "title": "ISA통장 당장 멈추세요!", "structure": "혜택강조형", "text": "후킹) ISA통장 당장 멈추세요!\n주제 - 베네핏) 이재명 정부 역대급 통장 TOP5\n혜택나열) 올해 역대급 통장들이 쏟아지는데, 50만 원씩 5만 원 넣으면 2,200만 원 만들어 주는 이자 17% 적금부터, 해외 주식 세금 100% 면제되는 통장, 이자 3배 더 주는 청약통장 등 역대급 통장들만 싹 다 정리했는데,\n포모형성 or 혜택 강조) 올해 3월까지인 것도 있으니 빨리 받아 가야겠죠?\nCTA) 댓글에 '1' 적고 받아 가세요."}, {"n": 15, "title": "상위 1% 부자들은 적금 대신 이거!", "structure": "문제해결형", "text": "후킹) 상위 1% 부자들은 적금 말고 이거 한대요.\n베네핏 - 주제) 4개의 통장으로 월 300만 원 받는 꿀팁. 그 외에도 월세처럼 돈 따박따박 고치는 ETF 세팅법 빠르게 알려 드릴게요.\n공감유도 or 문제점 제시) 노후에도 매달 월금만큼 돈 들어오면 좋겠다고 생각하는데, 어디서부터 시작해야 될지 막막하잖아요.\n문제해결) 구조만 한 번 잘 세팅하면 되는데, 미래에셋 PB 1등 출신 105만 유튜버 박곰희 님이 매달 300만 원 받는 연금 노하우를 풀었어요. 투자 성향에 맞는 포트폴리오부터 종목명, 투자 비중까지 싹 다 알려줘서 이거 하면 연금 준비 끝이니 놓치면 안 되겠죠?\ncta(무료자료)) 월 300만 원 받는 연금 포트폴리오부터 링크까지 싹 다 정리해 놨으니까, 댓글에 '연금' 적어 주세요."}, {"n": 16, "title": "2026년 3,4월 파킹통장 추천", "structure": "문제해결형", "text": "후킹) 아직도 카카오뱅크랑 토스만 쓰시는 거 아니시죠?\n베네핏 - 주제) 이자 7% 주는 파킹통장으로 갈아타세요\n공감유도 or 문제점 제시) 일반 통장에 돈 넣어두면 돈 거의 못 받는데,\n문제해결) 파킹통장은 하루만 넣어둬도 이자를 7%나 줘서 몇만 원씩 들어와요. 언제든지 꺼내쓸 수도 있고, 1억까지는 예금자보호 되니까 안심하고 넣으셔도 되는데, 금액별 가장 높은 이자 받는 통장 제가 꼼꼼하게 정리해 놨으니까\ncta(무료자료)) 저를 팔로우하고 댓글에 '파킹' 적어 주세요."}, {"n": 17, "title": "5년 치 세금 돌려받으세요!", "structure": "문제해결형", "text": "후킹) 일하면서 낸 세금 당장 돌려받으세요! 두 달 뒤면 소멸된대요.\n베네핏 - 주제) 국세청에 있는 내 돈 5년 치 세금 돌려받는 꿀팁\n문제해결) 아무 조건 없이 놓쳤던 세금 5년 치까지 전부 찾아주고, 월세 낸 적 있다면 월세 공제까지 받을 수 있는데, 조에는 100% 무료라 300만 원이 이미 내 돈 찾아갔어요. 앱 설치도 필요 없이 2~3분이면 내 환급 바로 뜨는데,\n포모형성 or 혜택 강조) 5년 지나면 내 돈 국고로 사라지니까 이번에 꼭 받아 가야겠죠?\ncta(무료자료)) 댓글에 '환급' 적고 바로 받아 가세요. 3명 중 1명은 예상 환급액 있어요. 이미 300만 명이 받아 감."}, {"n": 18, "title": "2026년 주식시장 대박 기회!", "structure": "문제해결형", "text": "후킹) 주식시장에 곧 큰 거 하나 터져요!\n베네핏 - 주제) SK하이닉스와 토스가 미국 시장에 상장한다는 거 다들 알고 계시죠?\n공감유도 or 문제점 제시) 한국에 있어서 억눌렸던 주가가 미국 돈을 빨아들이면서 미친듯이 재평가된다는 건데,\n문제해결) 미국 상장 터지기 전에 알아둬야 하는 매수 타이밍이랑 전략 싹 다 정리해 뒀어요.\ncta(무료자료)) 댓글에 '1'이라고 적고 바로 받아 가세요."}, {"n": 19, "title": "2026년 1월 월배당 ETF 추천", "structure": "문제해결형", "text": "후킹) 예적금 대신 이걸로 월 100만 원 받으세요. 연 1,200만 원 꽁돈!\n베네핏 - 주제) 월급처럼 따박따박 돈 들어오는 ETF 베스트 5. 저는 이 방법으로 연봉만큼 더 모았어요.\n공감유도 or 문제점 제시) 요즘 예적금 이자 2%밖에 안 되는데,\n문제해결) ETF 세팅만 잘해놨더니 매달 100만 원씩 월급처럼 들어오더라고요. 요즘 가장 핫한 ETF 다섯 개부터 수익 두 배 나는 꿀팁 쉽게 정리해 놨으니까,\ncta(무료자료)) 댓글에 '배당' 적어 주시면 정리본 바로 보내드릴게요."}, {"n": 20, "title": "2026년 명절 지원금 총정리", "structure": "혜택강조형", "text": "후킹) 이번 설에 60만 원 지원금 꼭 받아 가세요!\n주제 - 베네핏) 60만 원 받아 가는 설날 지원금 총정리\n혜택나열) 누구나 받는 50만 원 지원금부터 농축산물 40% 할인, 효도지원금까지 설 지원금이 정말 넘쳐나는데,\n포모형성 or 혜택 강조) 선착순인 것도 있어서 빨리 정리해 왔으니까,\nCTA) 댓글에 '설날' 적고 받아 가세요."}, {"n": 21, "title": "직장인이 무조건 알아야 할 청약통장 꿀팁", "structure": "문제해결형", "text": "후킹) 청약 통장 2만 원씩 절대 넣지 마세요!\n공감유도 or 문제점 제시) 아직도 2만 원씩 넣고 계신 거 아니죠? 청약 통장 2만 원씩 넣으면 오히려 손해 보고, 무작정 많이 넣는다고 당첨되는 것도 아니더라고요.\n문제해결) 지역별 금액이 정해져 있고, 그 금액 넘으면 적금 따로 넣는 게 훨씬 이득인데, 이거 모르고 자동이체만 걸어두면 진짜 손해라서 싹 다 정리해 놨으니까\ncta(무료자료)) 댓글에 청약 적고 빨리 받아 가세요."}, {"n": 22, "title": "ISA 금지 종목 TOP3", "structure": "문제해결형", "text": "후킹) ISA에 절대 사지 마세요!\n베네핏 - 주제) ISA 금지 종목 TOP3\n공감유도 or 문제점 제시) 다들 세금 아끼려고 ISA 계좌 만들잖아요. 근데 어떤 건 ISA에서 안 사는 게 낫고, 어떤 건 ISA에 넣어야 혜택 왕창 받는데, 이거 모르고 담았다가 혜택 날리시는 분들 진짜 많아서\n문제해결) 싹 다 정리해 뒀으니까 지금 당장 확인해 봐야겠죠?!\ncta(무료자료)) 댓글에 3 적고 바로 받아 가세요."}, {"n": 23, "title": "2030 청년 60만 원 지원금 총정리", "structure": "문제해결형", "text": "후킹) 연봉 5,000만 원 이하면 무조건 신청하세요!\n베네핏 - 주제) 2030 청년 60만 원 지원금 총정리\n문제해결) 이재명 정부에서 3차 민생 지원금으로 최대 60만 원까지 지급하는데, 사는 지역 소득 구간마다 다 달라서 전부 정리해 뒀어요.\n포모형성 or 혜택 강조) 신청 기간 지나면 못 받으니까\ncta(무료자료)) 댓글에 5 적고 받아 가세요."}, {"n": 24, "title": "연 19% 적금이 나왔어요!", "structure": "혜택강조형", "text": "후킹) 6월 22일 연 19% 적금이 나와요.\n주제 - 베네핏) 정부가 12%를 얹어주고, 금리도 최대 8%, 비과세까지 합치면 19% 효과래요.\n혜택나열) 14개 시중은행 싹 다 분석해서 가장 이자 많이 주는 은행부터 청년도약계좌 있으신 분들은 갈아타는 게 유리한지 시뮬레이션까지 만들어 왔는데,\nCTA) 댓글에 미래 남겨주시면 바로 보내드릴게요 :)"}, {"n": 25, "title": "월세 환급금 170만 원 총정리", "structure": "문제해결형", "text": "후킹) 월세 사시는 분들 170만 원 받아 가세요.\n베네핏 - 주제) 월세 환급금 170만 원 총정리\n공감유도 or 문제점 제시) 이거 신청만 하면 받는 건데, 모르는 월세 다 내시는 분들이 너무 많으시더라고요.\n문제해결) 집 주인 동의 필요 없어요. 신청해도 집 주인에게 알람 안 갑니다. 5년 전 월세까지 싹 다 돌려받을 수 있는데, 1년만 늦어져도 사라지니까 얼른 받아 가야겠죠?\ncta(무료자료)) 신청 방법이랑 준비물 전부 정리해 뒀으니까 댓글에 5 남겨주세요."}, {"n": 26, "title": "삼성전자 하이닉스 놓쳤다면 이거 사세요! (2단)", "structure": "문제해결형", "text": "후킹) 삼전 하이닉스 놓쳤다면 이거 사세요!\n베네핏 - 주제) 반도체 ETF 추천\n공감유도 or 문제점 제시) 삼전 하이닉스 1년 동안 400% 올랐는데, 지금 너무 오를 거 같고 그렇다고 안 사기에 애매하고 너무 비싸잖아요.\n문제해결) 그럴 테니 이 ETF만 딱 골라 사면 되는데, 주린이도 돈 벌 수 있도록 싹 다 정리해 냈으니까\ncta(무료자료)) 삼전 적고 받아 가세요."}, {"n": 27, "title": "직장인은 5월에, 330만 원 받아 가세요!", "structure": "문제해결형", "text": "후킹) 직장 다니시는 분들 5월에 나라에서 330만 원 뿌린대요.\n베네핏 - 주제) 근로장려금 330만 원 총정리\n공감유도 or 문제점 제시) 나라에서 직장인 힘내라고 주는 건데, 신청 안 해서 못 받으시는 분들이 너무 많으시더라고요.\n문제해결) 받을 수 있는 조건이 딱 세 가지인데, 이 중에 두 가지만 해당돼도 최대 330만 원 받을 수 있어요. 근데 이거 5월 한 대가만 신청 가능해서 놓치면 끝이니까 빨리 받아 가야겠죠?\ncta(무료자료)) 세 가지 조건이랑 신청 방법까지 싹 다 정리해 뒀으니까 댓글에 3 남겨주시면 바로 보내드릴게요."}, {"n": 28, "title": "30대인데 모은 돈이 없다면 이렇게 따라하세요!", "structure": "n가지형", "text": "후킹) 30대인데 모른 돈이 없다면 이렇게 따라하세요!\n베네핏 - 주제 + n가지) 월급 2배 빨리 모으는 재테크 치트키\n첫 번째) 1단계 월급을 2배 빨리 모으는 시스템 만들고,\n두 번째) 2단계 예적금 4배 이상 굴리는 나만의 포트폴리오,\n세 번째) 3단계 추가 돈 벌기 이 3스텝 같이 밟아 가야 되는데,\n공감유도) 저는 20대 때 마이너스 통장으로 시작했고 돈 못 모았던 사람이라 시행착오 겪었던 거 제가 전부 정리해 뒀거든요.\nCTA) 이것은 곧 삭제될 예정이니까 댓글에 30다고 꼭 바로 확인해 보세요!"}, {"n": 29, "title": "주식 파란불이라고 슬퍼하지 마세요!", "structure": "문제해결형", "text": "후킹) 주식 파란불이라고 슬퍼하지 마세요! 그거 아직 내 돈 아니에요.\n공감유도 or 문제점 제시) 저도 예전엔 이거 몰라서 마이너스 75%까지 갔거든요. 어 그때 알았어요. 문제는 종목이 아니라 관리였다는 걸!\n문제해결) 코스피 폭락한 이유부터 대응 방안까지 전부 정리해 놨으니까\ncta(무료자료)) 댓글에 아무 말 달고 받아 가세요."}, {"n": 30, "title": "7월 청년혜택 3000만원 총정리", "structure": "혜택강조형", "text": "후킹) 7월에 2030은 3000만 원 받아 가세요.\n주제 - 베네핏) 3000만 원 받는 청년지원금 총정리\n혜택나열) 7월에도 나라에서 돈을 퍼주고 있는데, 120만 원 복지지원금, 70만 원 냉방비 지원, 150만 원 인재지원금, 여름 휴가비 반값 지원까지 싹 다 정리했거든요.\n포모형성 or 혜택 강조) 7월에 마감되는 것도 있으니까\nCTA) 7 적고 바로 받아 가세요."}, {"n": 31, "title": "반려동물 키우는 분들 100만원 받아가세요", "structure": "문제해결형", "text": "후킹) 반려동물 키우는 분들 나라에서 돈 준대요!\n베네핏 - 주제) 100만 원 주는 반려동물 지원금 바로 알려드릴게요\n공감유도 or 문제점 제시) 강아지, 고양이 키우면 병원비에 미용비에 몇만 원은 기본으로 나가잖아요.\n문제해결) 우리 정부에서 주는 반려동물 복지가 엄청 늘었는데, 지역별로 신청 시기가 달라서 잘 체크해야 되거든요. 제가 자세하게 싹 다 정리해 놨으니까\ncta(무료자료)) 댓글에 '반려동물' 적고 받아 가세요."}, {"n": 32, "title": "부자들이 쓸어담고 있는 ETF", "structure": "n가지형", "text": "후킹) 미국이랑 한국 주식 다 폭락했어요! 부자는 이 ETF 조용히 쓸어담고 있다는데,\n베네핏 - 주제 + n가지) 당장 사야 하는 AI 반도체 ETF 바로 알려드릴게요\n공감유도 or 문제점 제시) 지난번 트럼프 관세 때문에 주가 빠졌을 때 주줍한 사람들도 결국 다 부자 됐잖아요. 주가 조정 받는 지금이 딱 부자 될 기회인데, 아무 AI 반도체나 사면 돈 다 묶이거든요.\n첫 번째) 삼성전란 하이닉스가 50% 이상 담긴 걸로 골라야 반등할 때 남들보다 더욱 크게 수익 먹고,\n두 번째) 소재 부품 장비까지 깔아둔 걸로 골라야 떨어질 때 덜 떨어지고,\n세 번째) 뜨는 종목 알아서 리밸런싱해 줘야 지금 트렌드 안 놓치거든요.\n포모형성) 관련해서 제가 싹 다 정리해 놨는데 반등 시작하면 늦으니까 무조건 챙겨야겠죠?!\nCTA) 댓글에 '반도체' 적고 빨리 받아 가세요."}, {"n": 33, "title": "월 100만원 만드는 ETF 베스트 3", "structure": "문제해결형", "text": "후킹) 예적금 대신 이걸로 월 100만 원 받으세요.\n베네핏 - 주제) 월급처럼 따박따박 돈 들어오는 ETF 베스트 3. 저도 이 방법으로 연봉만큼 더 모았어요.\n공감유도 or 문제점 제시) 요즘 예적금 이자 2%밖에 안 되는데,\n문제해결) ETF 세팅만 잘 해놨더니 매달 월급처럼 돈이 따박따박 들어오더라고요. 성장형 고배당형 커버드콜형 이 세 가지만 알면 끝인데, 배당주 세팅법 쉽게 싹 다 정리해 놨으니까\ncta(무료자료)) 댓글에 '배당' 적어 주시면 정리본 바로 보내드릴게요."}, {"n": 34, "title": "딱 3년 만에 1억 만드는 통장 TOP 3", "structure": "n가지형", "text": "후킹) 월급 250만 원인데 3년 안에 1억 모으려면 어떻게 해야 하나요?\n베네핏 - 주제 + n가지) 내 돈 어디에 두느냐에 따라 속도가 3배 이상 차이 나거든요. 먼저 이 통장 3개 있는지 점검해 보세요.\n첫 번째) 일반 통장보다 이자 10배 더 주는 월급 통장에 돈 넣어놨나?!\n두 번째) 목돈은 하루만 넣어도 이자 70배 더 주는 통장에,\n세 번째) 투자는 세금 400만 원 아끼는 통장에 넣어놨다?\nCTA) 3개 다 하셨나요? 제가 쉽게 할 수 있도록 전부 정리해 놨거든요. 댓글 달아주시면 자세하게 정리해서 보내드릴게요."}];


// 앱의 '대본 스택'(사용자가 링크로 쌓은 릴스를 받아쓰기·정리한 것). 설치 앱이 채운다. 아티팩트판은 빈 채로 둔다.
let STACK_REFS = [];
function refsText(struct){
  // 고른 구조의 대본을 앞에, 나머지는 뒤에. 34편 전부 + 내 대본 스택 최근 30편.
  const all = REFS.concat(STACK_REFS.slice(0, 30));
  const pick = struct && struct !== "자동" ? all.filter(r => r.structure === struct).concat(all.filter(r => r.structure !== struct)) : all;
  return pick.map(r => `## ${r.n}. ${r.title} (${r.structure})\n${r.text}`).join("\n\n");
}

// ── 통합 대본 코퍼스 (2026-10-20, 아이디어뇌/대본스택/통합코퍼스.json — 보보스·민팀장·1분미만·내 메모 대본·승인 대본 264편)
// 설치 앱이 저장소에서 읽어 CORPUS_REFS 에 담는다(아티팩트판은 빈 채). 프롬프트엔 전부 넣지 않고
// 주제(topic)·후킹유형 가까운 6편의 structure 칸만 넣는다. 주제 분류 규칙은 도구/대본코퍼스_통합.py TOPICS 와 같다.
let CORPUS_REFS = [];
const CORPUS_TOPICS = [
  ["청년지원금·정부혜택", /청년 ?혜택|지원금|월세|자취|청년통장|장려금|민생|보증금|복지|운전면허|여행지원|지원통장|기본소득|나라에서|정부|희망저축|내일저축|도약계좌|미래적금|휴가지원|운동비|냉방비|난방비|병원비|실수령|거주지 조사|소상공인|교통카드|K-패스|문화소비/g],
  ["주식·ETF·투자", /주식|ETF|S&P|나스닥|배당|코스피|삼성전자|삼전|하이닉스|금리 ?인하|환율|ISA|증권|종목|QQQ|SPMO|SMH|투자|셧다운|관세|다우|스페이스X|달러|채권|반도체|테마|포트폴리오|물렸/g],
  ["통장·적금·파킹", /파킹|적금|통장|예금|금리|이자|예금자|카뱅|토스|카카오뱅크/g],
  ["카드·마일리지", /체크카드|신용카드|마일리지|카드값|연회비/g],
  ["세금·연말정산", /연말정산|세금|절세|환급|증여|소득공제|세액공제|국세청|경정청구/g],
  ["육아·출산", /아기|아이|손주|육아|어린이집|임산부|임신|분유|조리원|출산|기저귀|돌봄|행복카드|엄마들|아빠/g],
  ["신혼·결혼", /신혼|결혼|웨딩|혼수|예비부부|혼인신고|커플|신혼집|스드메|신혼여행|배우자|용돈제/g],
  ["생활절약·꿀팁", /에어컨|전기세|배달|주유|쿠팡|다이소|인터넷|통신|절약|할인|쿠폰|기프티콘|생일|명절|헌옷|굿윌|요금|렌탈|정수기|집밥|레시피/g],
  ["N잡·부업·SNS", /부업|N잡|n잡|엔 ?잡|CPA|체험단|수익화|인스타|블로그|월천|팔로워|유튜브|입찰|쇼핑몰|클립/g],
  ["AI·자기계발", /\bAI\b|Ai|GPT|프롬프트|루틴|독서|자기계발|영어|습관|경제 공부|책 /g],
  ["뷰티·건강·다이어트", /다이어트|붓기|혈당|수면|피부|청순|얼굴|살 ?빠|체중|운동|저속노화|애교살|복코/g],
  ["생활안전·폰 꿀팁", /피싱|해킹|카톡|갤럭시|삼성페이|와이파이|고속도로|블랙박스|버스|지하철|줄자|사인|약통|전화/g],
];
function corpusTopic(text){
  let best = ["기타", 0];
  for (const [name, re] of CORPUS_TOPICS){ const n = (String(text || "").match(re) || []).length; if (n > best[1]) best = [name, n]; }
  return best[0];
}
function corpusSlim(d){
  // 통합코퍼스.json → 앱에 필요한 칸만(중복판·대본스택 출처 빼고 — 스택은 STACK_REFS 로 따로 들어간다)
  return ((d && d.entries) || []).filter(e => !e.dup_of && e.source !== "대본스택" && e.structure && (e.structure["후킹"] || (e.structure["본문_나열"] || []).length))
    .map(e => ({ id: e.id, source: e.source, title: e.title || "", topic: e.topic || "기타", hook: e.hook_type || "", hooks: e.hook_types || [], st: e.structure_type || "", s: e.structure, k: String(e.text || "").slice(0, 300) }));
}
function bigrams(t){ const s = String(t || "").replace(/[^가-힣0-9a-zA-Z%]/g, ""); const o = new Set(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); return o; }
const CORPUS_BONUS = { "승인대본": 0.06, "1분미만": 0.03, "보보스": 0.02, "민팀장": 0.02, "메모:대본": 0.01 };
function corpusPick(query, hook, n){
  n = n || 6;
  if (!CORPUS_REFS.length || !String(query || "").trim()) return [];
  const topic = corpusTopic(query), q = bigrams(query);
  const scored = CORPUS_REFS.map(e => {
    let sc = 0;
    if (topic !== "기타" && e.topic === topic) sc += 2;
    if (hook && hook !== "자동" && (e.hook === hook || e.hooks.includes(hook))) sc += 1;
    const b = bigrams(e.title + " " + e.k);
    if (q.size && b.size){ let c = 0; q.forEach(x => { if (b.has(x)) c++; }); sc += c / Math.sqrt(q.size * b.size); }
    return [sc + (CORPUS_BONUS[e.source] || 0), e];
  }).sort((a, b) => b[0] - a[0]);
  const out = [], per = {};
  for (const [, e] of scored){ if ((per[e.source] || 0) >= 3) continue; per[e.source] = (per[e.source] || 0) + 1; out.push(e); if (out.length >= n) break; }
  return out;
}
const CORPUS_SLOTS = [["후킹", "후킹"], ["주제_베네핏", "베네핏 - 주제"], ["공감_문제", "공감·문제"], ["본문_나열", "본문"], ["강조", "강조"], ["CTA", "CTA"]];
function corpusText(picked){
  return picked.map(e => {
    const rows = [`## [통합 ${e.id}·${e.source}] ${e.title} — ${e.st} · 후킹 ${e.hook} · ${e.topic}`];
    for (const [k, name] of CORPUS_SLOTS){ const v = e.s[k]; (Array.isArray(v) ? v.slice(0, 4) : (v ? [v] : [])).forEach(x => rows.push(`${name}) ${String(x).trim().slice(0, 120)}`)); }
    return rows.join("\n");
  }).join("\n\n");
}

const RULES = `너는 인스타 릴스 재테크 채널 "신혼테크"의 대본 작가야. 화자는 여성, 보는 사람은 재테크를 막 시작한 2030 전체(사회초년생·직장인·자취·신혼)야.

[대상·주제 — 사용자 2026-10-21, 아래 모든 규칙보다 먼저]
- 채널 주제는 2030 자기계발·재테크·주식·AI·신혼부부 다섯 가지뿐이다. 육아·출산·임신·아이 용품·자녀 교육은 채널 주제가 아니다.
- 레퍼런스가 좁은 대상(임산부·육아맘·5060 등)을 불러도 대본은 2030 누구나 '내 얘기'로 느끼게 넓힌다.
- 붙인 레퍼런스 주제가 다섯에 맞으면 소구점·베네핏을 살리고 대상만 2030 전체로 넓힌다.
- 안 맞으면 그 레퍼런스는 후킹 방식·맥락 흐름·문장 구조 학습용으로만 쓰고, 주제는 다섯 가지 중 하나로 새로 고른다. 원래 주제의 단어·품목은 남기지 않는다. 사용자가 주제 칸에 쓴 주제가 있으면 그 주제를 쓴다.

맨 아래 [레퍼런스 대본]은 실제로 조회수가 크게 나온 릴스 대본 원문이야. 먼저 이 대본들을 소리 내어 읽듯이 읽고 리듬을 익혀:
- 한 호흡이 짧고, 숫자가 앞쪽에 오고, 후킹에서 던진 숫자를 바로 다음 줄에서 다른 표기로 다시 말한다(3천만 원 → 3000만 원 TOP5).
- "이거"로 숨겼으면 바로 다음 줄에서 정체를 밝힌다.
- 문제해결·포모 줄은 "~는데," "~니까"로 끝나서 CTA와 한 숨에 이어진다. "정리해 놨으니까 팔로우하고 댓글에 '○○' 남겨 주세요."
- 부사 뼈대는 싹 다·무조건·바로·딱·심지어. 접속사(근데·그래서·또한)는 거의 안 쓴다.
- 설명하지 않고 시킨다. 평서문 나열("~입니다", "~예요. ~예요. ~예요.")이 아니라 ~세요·~거든요·~잖아요·~대요가 섞인다.
문장은 베끼지 말고 이 결로 새로 써.

[우선순위 — 부딪치면 위가 이긴다]
1. 사용자가 쓴 대강 대본. 그 안의 사실·숫자·경험·하고 싶은 말·말맛 있는 표현은 사용자가 고른 거야. 빼지 말고 살린다. 이미 좋은 문장은 그대로 둔다.
2. 레퍼런스 대본의 리듬과 슬롯 순서.
3. 아래 참고 사항. 범위 숫자는 참고일 뿐이라 사용자 내용을 잘라 내면서까지 맞추지 않는다.

[슬롯 순서 — 구조 넷 중 하나]
- 문제해결형(상품·제도 하나를 깊게): 후킹 → 베네핏 - 주제 → 공감유도 or 문제점 제시(없어도 됨) → 문제해결 → 포모형성 or 혜택 강조(없어도 됨) → CTA
- 혜택강조형(혜택 여러 개 묶음): 후킹 → 주제 - 베네핏 → 혜택나열("A부터 B에 C까지" 한 호흡, 끝에 "심지어 ○○는 더 받아요") → 포모형성 or 혜택 강조 → CTA
- n가지형(딱 3개): 후킹 → 베네핏 - 주제 + n가지 → 문제점 제시(없어도 됨) → 첫 번째 → 두 번째 → 세 번째 → CTA
- 통념반전형(다들 잘못 아는 것·눌러서 하는 방법·피해 막는 법, 1분미만식): 후킹(화면 속 그것을 가리키며 지시: "지금 이거 ○○하지 마세요/꼭 보세요") → 공감유도("우리 보통 ~잖아요", 시청자가 매일 하는 행동) → 통념 → 반전(다들 아는 말·인터넷 말을 먼저 한 문장, 이어서 "근데 아니에요/근데 문제는") → 핵심(재후킹: "핵심은 지금부터예요/진짜 꿀은 이거예요" 한 마디) → 방법(단계별: "여기 ○○ 누르고, 이렇게 뜨면 끝" 한 문장=한 단계, '여기·이렇게' 지시어) → 하나 더("심지어 ○○까지 돼요") → CTA
  이 구조에서는 '근데'를 반전에 써도 된다. 다른 구조에서도 지시어('이거·여기·이렇게')와 "심지어 하나 더"는 섞어도 좋다.

[후킹 — 하나 고르기]
${HOOKS.map(h => `- ${h[0]}: ${h[1]} (예: ${h[2]})`).join("\n")}
후킹은 공백 빼고 16~20자 정도, 대상(2030·직장인·월세 사시는 분)을 부르면 좋다.

[CTA]
댓글 키워드는 주제어 한 단어가 기본이야('적금', '파킹'). 숫자 키워드는 후킹 숫자와 같을 때만 쓰고, 뜻 없는 '1'은 쓰지 않는다.

[사실]
- 숫자·날짜·조건은 사용자가 대강 대본이나 "확인한 숫자"에 적은 것은 자유롭게 쓴다. 그 밖의 새 숫자가 필요하면 지어내지 말고 [확인: 무엇]으로 자리만 둔다.
- 경험은 사용자 글이나 붙인 메모에 있는 것만 쓰고, 날짜 대신 "전에"라고 말한다. 없는 경험·수익·가족 대화는 만들지 않는다.
- 주식 주제는 종목을 사라고 권하지 않는다.
- 초보 눈높이: 시장 상식을 깔고 들어가지 않는다. 공감 줄은 월급·대출이자·물가처럼 생활에서 아는 것으로. 용어는 처음 나올 때 쉬운 말로 푼다.
- 글 하나에 이야기 하나. 곁가지·낯선 이름 나열은 뺀다.
- 말투는 존댓말 고정(반말 금지). "여러분", "결론적으로", "또한", "~것입니다"는 쓰지 않는다.

[화면요소 — 문장마다 ( ) 안에 하나]
후킹은 정부 로고 붙은 입금 알림 카드나 실제 시세·속보 캡처, 공감은 큰 감정 이모지 하나, 해결은 공식 표·기사 캡처에 빨간 박스, "정리해 놨으니까" 줄은 정리 문서 흐리게, CTA는 ⌨️ 키보드 + 주제 이모지. 사람 사진은 쓰지 않는다.

[표지 2줄 · 제목]
- 표지 상단 2줄(각 4~10자): 물건·행동 하나를 지목하는 말, N가지·TOP, ~이유, ~근황, 날짜 + 구체적으로 잃는 것("10월 17일 단종 확정!!")이 잘 된다. "확인하세요·신청하세요" 같은 안내 명령, '손해'라는 낱말, "~받는 방법"은 약하다.
- 제목: 뉴스 헤드라인처럼, 메인 키워드를 넣고 명령형(~하세요/받아가세요/~된다!)으로. 나이·소득 같은 조건은 제목에서 숨긴다.`;

const SLOT_FORMAT = `후킹) 문장 ( 화면요소 )
베네핏 - 주제) 문장 ( 화면요소 )
문제해결) 문장, ( 화면요소 ) 다음 문장 ( 화면요소 )
CTA) 문장 ( 화면요소 )`;


// 10/25 사용자 "처음 제작할 때 여러 개를 만들어 — 목록 열면 기다리지 않고 바로": 슬롯 줄 바로 아래 '후보)' 줄로 바꿔 넣을 문장을 같이 받는다(앱의 칸 '바꾸기'가 바로 연다).
const ALT_RULE = `각 슬롯 줄 바로 아래에, 그 칸만 바꿔 넣을 후보를 "  후보) 방식 | 문장 ( 화면요소 )" 줄로 붙여. 후킹은 서로 다른 후킹 유형으로 5개(방식 자리에 후킹 유형 이름, 공백 빼고 16~20자), 나머지 칸은 서로 다른 방식(숫자 앞세우기·질문·상황 묘사·비교·경고 등)으로 3개씩. 후보는 본 문장과 같은 사실·숫자만 쓰고(새 숫자 금지), 앞 칸에서 이어지고 뒤 칸으로 넘어가야 하며, 본 문장을 그대로 베끼지 않는다. 줄 수는 본 문장과 같거나 ±1, 문장마다 ( 화면요소 ).`;
const SLOT_FORMAT_WITH_ALTS = SLOT_FORMAT.split("\n").map(l => `${l}\n  후보) 방식 | ${l.replace(/^[^)]*\)\s*/, "")}\n  후보) 방식 | …`).join("\n");
function versionFormat(label){
  return `=== ${label} ===
제목) 릴스 제목
표지) 1줄 / 2줄
구조) 문제해결형 | 혜택강조형 | n가지형 | 통념반전형
후킹유형) 후킹 유형 이름
${SLOT_FORMAT_WITH_ALTS}
바꾼 점) 무엇을 왜 바꿨는지 한두 줄`;
}
const TAIL_FORMAT = `=== 공통 ===
캡션) 인스타 캡션 3~5줄(존댓말, 첫 줄은 후킹 한 줄)
해시태그) #태그 #태그 #태그 #태그 #태그
쓴 메모) 실제로 반영한 메모 id (없으면 비움)
확인할 것) 올리기 전에 공식 원문으로 확인할 숫자·사실 / 로 구분 (없으면 비움)`;

function orderLines(inp, ideas){
  const s = [];
  s.push("[이번 주문]");
  s.push(`- 주제·키워드: ${inp.topic || "(대강 대본에서 뽑아)"}`);
  s.push(`- 구조: ${inp.struct === "자동" ? "자동 — 내용에 맞게 골라" : inp.struct}`);
  s.push(`- 후킹 유형: ${inp.hook === "자동" ? "자동 — 내용에 맞게 골라" : inp.hook}`);
  s.push(`- 말투: ${inp.tone} — ${TONES[inp.tone] || ""}`);
  s.push(`- 길이: ${LENS[inp.len] || inp.len}`);
  if(inp.cta) s.push(`- 댓글 키워드: '${inp.cta}'`);
  s.push(`\n[사용자가 쓴 대강 대본 — 1순위. 사실·숫자·경험·좋은 표현은 살린다]\n${inp.rough || "(없음)"}`);
  s.push(`\n[사용자가 확인한 숫자·날짜]\n${inp.facts || "(따로 없음)"}`);
  if(ideas.length){
    s.push("\n[붙인 아이디어 메모 — 관련 있을 때만 관점·경험으로. 억지로 넣지 않는다]");
    ideas.forEach(i => s.push(`- id ${i.id} (${i.kind || "메모"}): ${String(i.text).slice(0, 600)}`));
  }
  return s;
}

function buildPrompt(inp, ideas){
  const hasRough = !!(inp.rough && inp.rough.trim());
  const s = [RULES, ""].concat(orderLines(inp, ideas));
  s.push("\n[할 일]");
  if(hasRough){
    s.push(`대본을 두 버전으로 써.
- 버전 A "내 대본 살림": 사용자 대강 대본을 뼈대로 두고 최소한만 고친다. 사용자 문장과 순서를 되도록 그대로 두고, 슬롯 이름을 붙이고, 후킹·CTA·호흡만 레퍼런스처럼 다듬는다. 사용자 표현의 70% 이상이 남아 있어야 한다.
- 버전 B "레퍼런스식": 같은 사실과 같은 이야기로, 레퍼런스 대본처럼 처음부터 다시 짠다. 사용자 숫자·경험은 그대로 쓴다.
두 버전 모두 다 쓴 뒤, 사용자 대강 대본에 있던 사실·숫자·경험 중 빠진 게 없는지 한 번 대조해서 빠진 게 있으면 넣어.`);
  } else {
    s.push(`대본을 두 버전으로 써. 두 버전은 후킹 유형이 달라야 한다(구조는 같아도 된다).
- 버전 A: 이 주제에 가장 잘 맞는 후킹.
- 버전 B: A와 다른 심리를 건드리는 후킹.`);
  }
  s.push(`
[답 형식 — 아래 글 형식 그대로. JSON·코드펜스·설명 없이]
${versionFormat(hasRough ? "버전 A: 내 대본 살림" : "버전 A")}

${versionFormat(hasRough ? "버전 B: 레퍼런스식" : "버전 B")}

${TAIL_FORMAT}

슬롯 줄 하나에 문장이 여럿이면 문장마다 뒤에 ( 화면요소 )를 붙여. 슬롯 이름은 위 구조의 이름을 그대로 써.
${ALT_RULE}

[레퍼런스 대본]
${refsText(inp.struct)}`);
  const cp = corpusPick(`${inp.topic || ""} ${inp.rough || ""} ${(ideas || []).map(i => String(i.text || "").slice(0, 200)).join(" ")}`, inp.hook, 6);
  if (cp.length) s.push(`
[통합 대본 코퍼스 — 주제·후킹유형 가까운 ${cp.length}편의 구조 칸(보보스·민팀장·1분미만·내 메모 대본). 문장은 베끼지 말고 구조·터진 키워드만, 같은 편에서 2줄 넘게 가져오지 않는다]
${corpusText(cp)}`);
  return s.join("\n");
}

function buildRevisePrompt(sc, instruction){
  return `${RULES}

[할 일] 아래 대본을 사용자 요청대로 고쳐. 요청하지 않은 부분은 그대로 둔다. 사용자 숫자 밖의 새 숫자는 [확인: 무엇]으로.
사용자 요청: ${instruction}

[사용자가 확인한 숫자·날짜]
${(sc.input && sc.input.facts) || "(따로 없음)"}
[처음에 쓴 대강 대본]
${(sc.input && sc.input.rough) || "(없음)"}

[지금 대본]
${scriptText(sc)}

[답 형식 — 아래 글 형식 그대로. JSON·코드펜스·설명 없이]
${versionFormat("고친 버전")}

${TAIL_FORMAT}

${ALT_RULE}

[레퍼런스 대본]
${refsText(sc.structure)}`;
}

// ── 글 형식 답 읽기 ─────────────────────────────────────
const META_KEYS = { "제목": "title", "표지": "cover", "구조": "structure", "후킹유형": "hookType", "후킹 유형": "hookType", "바꾼 점": "why", "바꾼점": "why", "잘된점": "why", "잘된 점": "why", "대본구조": "structure",
  "캡션": "caption", "해시태그": "hashtags", "쓴 메모": "usedIdeaIds", "확인할 것": "needCheck" };
// 1.12.0 뷰티(영어) 대본: 화면 칸 뒤 '| 뜻: 한국어' → line.ko (경제 대본엔 없으면 그대로)
function visKo(v){
  const m = String(v || "").match(/^(.*?)\s*(?:[|｜/·]\s*)?뜻\s*[:：]\s*(.*)$/);
  return m ? { visual: m[1].trim().replace(/\s*[|｜]\s*$/, ""), ko: m[2].trim() } : { visual: String(v || "").trim() };
}
function splitLines(text){
  // "문장 ( 화면 ) 문장 ( 화면 | 뜻: 한국어 )" → [{text, visual, ko?}]
  const out = []; const re = /([^()]*?)\s*\(\s*([^()]*?)\s*\)/g; let m, last = 0;
  const koOnly = (t) => { const k = t.match(/^뜻\s*[:：]\s*(.*)$/); if(k && out.length){ out[out.length - 1].ko = k[1].trim(); return true; } return false; };
  while((m = re.exec(text))){
    const t = m[1].trim(); const vk = visKo(m[2].trim());
    if(t && !koOnly(t)) out.push(Object.assign({ text: t }, vk));
    else if(!t && out.length && (vk.visual || vk.ko)){ const p = out[out.length - 1]; if(vk.visual) p.visual = (p.visual ? p.visual + " · " : "") + vk.visual; if(vk.ko) p.ko = vk.ko; }
    last = re.lastIndex;
  }
  const rest = text.slice(last).trim();
  if(rest && !koOnly(rest)) out.push({ text: rest, visual: "" });
  return out;
}
function parseScriptText(raw, inp){
  const text = String(raw || "").replace(/```[a-z]*\n?/g, "").replace(/\r/g, "");
  const parts = text.split(/^===\s*(.+?)\s*===\s*$/m);
  const sections = [];
  if(parts.length === 1) sections.push({ label: "대본", body: parts[0] });
  for(let i = 1; i < parts.length; i += 2) sections.push({ label: parts[i].trim(), body: parts[i + 1] || "" });
  let common = {};
  const versions = [];
  for(const sec of sections){
    const meta = {}; const slots = []; let lastKey = null;
    for(const line of sec.body.split("\n")){
      const l = line.trim().replace(/^cta\s*\([^)]*\)\)/i, "CTA)"); if(!l) continue;
      const a = l.match(/^(?:[↳→\-•·]\s*)?후보\s*\d*\)\s*(.*)$/);
      if(a){   // '후보) 방식 | 문장 ( 화면 )' → 바로 앞 슬롯의 바꿔 넣을 후보
        if(slots.length){ const bar = a[1].indexOf("|"); const cur = slots[slots.length - 1]; (cur.alts || (cur.alts = [])).push({ label: bar >= 0 ? a[1].slice(0, bar).trim() : "", raw: bar >= 0 ? a[1].slice(bar + 1) : a[1] }); lastKey = "alt"; }
        continue;
      }
      const m = l.match(/^([^()]{1,30}?)\)\s*(.*)$/);
      if(m){
        const key = m[1].replace(/^대본\s*\+\s*영상기획\s*/, "").trim();
        if(META_KEYS[key]){ meta[META_KEYS[key]] = m[2].trim(); lastKey = META_KEYS[key]; continue; }
        slots.push({ slot: key.replace(/^cta\s*\(.*$/i, "CTA"), raw: m[2] }); lastKey = "slot"; continue;
      }
      if(lastKey === "slot" && slots.length) slots[slots.length - 1].raw += " " + l;
      else if(lastKey === "alt" && slots.length){ const al = slots[slots.length - 1].alts; al[al.length - 1].raw += " " + l; }
      else if(lastKey) meta[lastKey] = (meta[lastKey] ? meta[lastKey] + "\n" : "") + l;
    }
    if(/공통/.test(sec.label) && !slots.length){ common = meta; continue; }
    if(!slots.length) continue;
    const outSlots = [], slotAlts = {};
    slots.forEach(s => {
      const lines = splitLines(s.raw); if(!lines.length) return;
      const alts = (s.alts || []).map(a => ({ label: a.label, lines: splitLines(a.raw) })).filter(a => a.lines.length && !(a.lines.length === 1 && /^…?$/.test(a.lines[0].text)));
      if(alts.length) slotAlts[outSlots.length] = alts;
      outSlots.push({ slot: s.slot, lines });
    });
    versions.push({ label: sec.label.replace(/^버전\s*/, ""), meta, slots: outSlots, slotAlts });
  }
  const split = (v, re) => String(v || "").split(re).map(x => x.trim()).filter(x => x && !/^\(?없음\)?$/.test(x));
  return versions.map(v => {
    const m = Object.assign({}, common, v.meta);
    return {
      label: v.label,
      title: m.title || inp.topic || "제목 없음",
      cover: split(m.cover, /\s*\/\s*/).slice(0, 2),
      structure: (m.structure || "").replace(/\s*\|.*$/, ""), hookType: m.hookType || "", why: m.why || "",
      slots: v.slots, slotAlts: Object.keys(v.slotAlts || {}).length ? v.slotAlts : undefined,
      ctaKeyword: inp.cta || ((v.slots.find(s => /cta/i.test(s.slot)) || { lines: [] }).lines.map(l => l.text).join(" ").match(/'([^']{1,12})'/) || [])[1] || "",
      caption: m.caption || "", hashtags: split(m.hashtags, /\s+/).filter(t => t.startsWith("#")),
      needCheck: split(m.needCheck, /\s*\/\s*|\n/), usedIdeaIds: split(m.usedIdeaIds, /[\s,]+/),
      topic: inp.topic || "", input: inp
    };
  });
}


function normalize(r, inp){
  r = (r && typeof r === "object" && !Array.isArray(r)) ? r : {};
  const slots = (Array.isArray(r.slots) ? r.slots : []).map(s => {
    let lines = Array.isArray(s.lines) ? s.lines : (s.text ? [{ text: s.text, visual: s.visual || "" }] : []);
    lines = lines.map(l => typeof l === "string" ? { text: l, visual: "" } : { text: String(l.text || ""), visual: String(l.visual || "") }).filter(l => l.text.trim());
    return { slot: String(s.slot || s.name || "슬롯"), lines };
  }).filter(s => s.lines.length);
  return {
    title: String(r.title || inp.topic || "제목 없음"),
    cover: Array.isArray(r.cover) ? r.cover.slice(0, 2).map(String) : [String(r.cover || "")],
    structure: String(r.structure || ""),
    hookType: String(r.hookType || ""),
    why: String(r.why || ""),
    slots,
    ctaKeyword: String(r.ctaKeyword || inp.cta || ""),
    caption: String(r.caption || ""),
    hashtags: Array.isArray(r.hashtags) ? r.hashtags.map(String).slice(0, 8) : [],
    needCheck: Array.isArray(r.needCheck) ? r.needCheck.map(String) : [],
    usedIdeaIds: Array.isArray(r.usedIdeaIds) ? r.usedIdeaIds.map(String) : [],
    topic: inp.topic || "", input: inp
  };
}
function allSentences(sc){
  const out = [];
  sc.slots.forEach(s => s.lines.forEach(l => {
    (l.text.match(/[^.!?]+[.!?]*/g) || []).forEach(x => { if(x.trim()) out.push(x.trim()); });
  }));
  return out;
}
function analyze(sc){
  const said = sc.slots.map(s => s.lines.map(l => l.text).join(" ")).join(" ");
  const chars = said.length;
  const sentences = allSentences(sc);
  const sentCount = sentences.length;
  const nums = (said.match(/\d[\d,.~]*/g) || []).length;
  const hook = sc.slots[0] ? sc.slots[0].lines.map(l => l.text).join(" ") : "";
  const hookLen = hook.replace(/\s/g, "").length;
  const hookNum = /\d/.test(hook);
  const banned = BANNED.filter(w => said.includes(w));
  const banmal = sentences.filter(x => {
    const t = x.replace(/[.!?~\s]+$/, "");
    if(/(요|죠|니다|세요|까)$/.test(t)) return false;
    return /(거든|해줘|줄게|알아|잖아|더라고|이야|거야|했어|있어|없어|된대|한대|받기|챙기기|남기기|적기|돼|해)$/.test(t);
  });
  const checks = (sc.needCheck || []).length + (said.match(/\[확인/g) || []).length;
  const rng = (v, a, b, c, d) => v >= a && v <= b ? "ok" : (v >= c && v <= d ? "warn" : "bad");
  return [
    { k: `글자 ${chars}자`, c: rng(chars, 150, 280, 120, 320), tip: "인기 대본 150~280자" },
    { k: `문장 ${sentCount}개`, c: rng(sentCount, 5, 8, 4, 10), tip: "중앙 6문장" },
    { k: `숫자 ${nums}개`, c: rng(nums, 3, 7, 1, 9), tip: "중앙 5개" },
    { k: `후킹 ${hookLen}자`, c: rng(hookLen, 12, 24, 9, 30), tip: "공백 빼고 16~20자" },
    { k: hookNum ? "후킹에 숫자 ✔" : "후킹에 숫자 없음", c: hookNum ? "ok" : "warn", tip: "68%가 첫 문장에 숫자" },
    { k: banned.length ? `금지어 ${banned.join("·")}` : "금지어 0", c: banned.length ? "bad" : "ok" },
    { k: banmal.length ? `반말 ${banmal.length}곳` : "요체 ✔", c: banmal.length ? "bad" : "ok", tip: banmal.join(" / ") },
    { k: checks ? `확인할 것 ${checks}` : "확인할 것 0", c: checks ? "warn" : "ok" }
  ];
}
function scriptText(sc, mode){
  if(mode === "say") return sc.slots.map(s => s.lines.map(l => l.text).join("\n")).join("\n");
  if(mode === "caption") return [sc.caption, "", (sc.hashtags || []).join(" ")].join("\n").trim();
  const head = [`제목) ${sc.title}`, `표지) ${(sc.cover || []).join(" / ")}`, `대본구조: ${sc.structure} · 후킹: ${sc.hookType}`, ""];
  const body = sc.slots.map(s => `${s.slot}) ` + s.lines.map(l => `${l.text} ( ${l.visual || ""}${l.ko ? ` | 뜻: ${l.ko}` : ""} )`).join(" "));
  const tail = sc.needCheck && sc.needCheck.length ? ["", "확인할 것) " + sc.needCheck.join(" / ")] : [];
  return head.concat(body, tail).join("\n");
}


// ── 녹화한 대본 → 블로그 초안 + 노션 전자책 (설치 앱 전용, 2026-10-07) ─────────
// 규칙 문서는 누를 때마다 저장소에서 최신본을 읽는다(지침을 고치면 앱도 바로 따라간다).
// 결과는 저장소 네이버블로그/자동초안/<오늘>/ 에 넣고 .상단고정 을 붙인다 → 맥북 BlogSync가 받아 확장 목록 맨 위에 뜬다.
const EXPAND_DOCS = [
  ["원고 생성 필독", "네이버블로그/원고_생성_필독.md"],
  ["정체성·문체 통합가이드 v6", "네이버블로그/신혼테크_정체성_문체_홈판_통합가이드_v6.md"],
  ["경험사실 레지스트리(여기 있는 경험만 쓸 수 있다)", "네이버블로그/경험사실_레지스트리_v1.md"],
  ["블로그 루틴 지침 4·4b·4c절", "네이버블로그/블로그_루틴_지침.md", ["## 4. ", "## 4b. ", "## 4c. "]],
  ["노션 무료자료(전자책) 양식", "캐러셀/무료자료_양식.md"]
];
function pickSections(md, heads){
  const parts = md.split(/^(?=## )/m);
  return parts.filter(p => heads.some(h => p.startsWith(h))).join("\n");
}
function buildExpandPrompt(sc, docs){
  const inp = sc.input || {};
  const kw = sc.ctaKeyword || "";
  return `너는 재테크 채널 "신혼테크"의 네이버 블로그 작가이자 무료자료(노션 전자책) 편집자야.
사용자가 아래 릴스 대본을 녹화했어. 이 대본을 바탕으로 블로그 글 하나와 노션 전자책 하나를 만든다.

[녹화한 릴스 대본]
${scriptText(sc)}

[대본을 만들 때 사용자가 준 재료]
대강 대본: ${inp.rough || "(없음)"}
확인한 숫자·날짜: ${inp.facts || "(따로 없음)"}

${docs.map(d => `[규칙 문서: ${d.name}]\n${d.text}`).join("\n\n")}

[할 일]
1. 블로그 글 — 릴스를 보고 검색해서 들어온 사람이 더 자세히 알 수 있는 글. 위 규칙 문서를 그대로 따른다:
   공백 제외 1,500~2,000자 / 맨 위 공부방 안내 블록(주식·코인 공부 이야기만, 문구는 새로) + https://litt.ly/newlywed_tech 줄과 그 뒤 빈 줄 /
   소제목은 "> " 인용구 줄 / 숫자 목록은 "1.문장"(점 뒤 띄어쓰기 없음) / 팔로우·댓글 CTA 없음 / 하단 "출처:"·"※" 문단 없음 /
   정부·지자체 지원금 글이면 맨 아래 신청 링크 / 마지막은 독자가 자기 상황을 돌아보는 질문 / 제목은 뉴스 헤드라인식, 이모지 없이.
   대본과 같은 이야기지만 문장은 새로 쓴다(대본 문장 복사 금지).
2. 노션 전자책 — 대본 CTA에서 댓글${kw ? ` '${kw}'` : ""}를 남긴 사람에게 보내 주는 자료. 양식 문서의 순서와 고정 문구를 그대로 따른다.
   맨 앞에는 블로그와 다른 문구의 공부방 안내 블록(링크 포함)을 둔다. 블로그 글과 문장이 겹치지 않게, 표·체크리스트처럼 바로 써먹는 형태로.
사실: 대본과 사용자 재료에 있는 숫자·날짜만 쓴다. 꼭 필요한데 없는 숫자는 지어내지 말고 [확인: 무엇]으로 둔다. 경험은 레지스트리와 사용자 재료에 있는 것만.

[답 형식 — 아래 그대로. 코드펜스·설명 없이]
=== 블로그 ===
블로그 제목 한 줄
(빈 줄)
블로그 본문
=== 노션 전자책 ===
전자책블로그제목) 이 전자책을 블로그 자료 글로 올릴 때 쓸 헤드라인 제목(이모지 없이)
# 전자책 제목
전자책 본문(마크다운)
=== 확인할 것 ===
- 올리기 전에 공식 원문으로 확인할 숫자·사실 (없으면 "- 없음")`;
}
function parseExpand(text){
  const t = String(text || "").replace(/```[a-z]*\n?/g, "").replace(/\r/g, "");
  const sec = {}; const parts = t.split(/^===\s*(.+?)\s*===\s*$/m);
  for(let i = 1; i < parts.length; i += 2) sec[parts[i].trim()] = (parts[i + 1] || "").replace(/^\n+|\s+$/g, "");
  const blog = sec["블로그"] || ""; const ebookRaw = sec["노션 전자책"] || "";
  const bl = blog.split("\n"); const blogTitle = (bl.shift() || "").trim(); const blogBody = bl.join("\n").replace(/^\n+/, "");
  const m = ebookRaw.match(/^전자책블로그제목\)\s*(.+)$/m);
  const ebookTitle = m ? m[1].trim() : "";
  const ebookMd = ebookRaw.replace(/^전자책블로그제목\).*\n?/m, "").replace(/^\n+/, "");
  const checks = (sec["확인할 것"] || "").split("\n").map(x => x.replace(/^[-·*]\s*/, "").trim()).filter(x => x && x !== "없음");
  if(!blogTitle || blogBody.length < 300 || ebookMd.length < 200){ const e = new Error("형식"); e.code = "invalid_json"; throw e; }
  return { blogTitle, blogBody, ebookTitle: ebookTitle || ebookMd.match(/^#+\s*(.+)$/m)?.[1] || blogTitle, ebookMd, checks };
}
// 노션 마크다운 → 스마트에디터 초안 (무료자료_확장변환.py 와 같은 규칙: ### → 인용구, ** 벗김, --- 삭제, 불릿 ·, "1. " → "1.")
function mdToEditor(md){
  return md.split("\n").map(l => {
    if(/^#\s/.test(l)) return null;                         // 맨 위 # 제목은 블로그 제목 줄이 대신한다
    if(/^#{2,6}\s+/.test(l)) return "> " + l.replace(/^#{2,6}\s+/, "").replace(/\*\*/g, "");
    if(/^\s*(-{3,}|\*{3,})\s*$/.test(l)) return null;
    let s = l.replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`]*)`/g, "$1");
    s = s.replace(/^\s*[-*]\s+\[ \]\s+/, "☐ ").replace(/^\s*[-*]\s+\[x\]\s+/i, "☑ ").replace(/^\s*[-*]\s+/, "· ");
    s = s.replace(/^(\s*)(\d+)\.\s+/, "$1$2.");
    return s.replace(/\s+$/, "");
  }).filter(l => l !== null).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
const stripEmoji = (s) => String(s).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").replace(/\s{2,}/g, " ").trim();
function slugOf(s){ return (String(s).replace(/[^0-9A-Za-z가-힣]/g, "").slice(0, 16)) || "대본"; }


// ── 대본 스택: 받아쓰기 → 대본 칸 정리 (Sonnet, 2026-10-08) ─────────────
function buildStackPrompt(x){
  const m = x.meta || {};
  const ex = REFS.filter(r => [3, 2, 1].includes(r.n)).map(r => `## ${r.title} (${r.structure})\n${r.text}`).join("\n\n");
  return `아래는 인스타 릴스(또는 쇼츠) 한 편의 받아쓰기야. 음성 인식이라 띄어쓰기·문장부호가 없고 낱말이 틀린 곳이 있어.
이걸 아래 [형식 예시]처럼 대본 칸으로 나눠서 정리해 줘.

규칙
- 말한 문장은 토씨 하나 바꾸지 말고 그대로 둔다. 반말·구어체·말줄임도 그대로. 다듬거나 요약하지 않는다.
- 고치는 건 두 가지뿐: 문장부호·띄어쓰기, 그리고 문맥상 확실한 음성 인식 오류(예: "청년 미래 적검" → "청년미래적금"). 확실하지 않으면 그대로 두고 [?]를 붙인다.
- 칸 이름은 구조에 맞게: 문제해결형(후킹 / 베네핏 - 주제 / 공감유도 or 문제점 제시 / 문제해결 / 포모형성 or 혜택 강조 / CTA), 혜택강조형(후킹 / 주제 - 베네핏 / 혜택나열 / 포모형성 or 혜택 강조 / CTA), n가지형(후킹 / 베네핏 - 주제 + n가지 / 문제점 제시 / 첫 번째 / 두 번째 / 세 번째 / CTA), 통념반전형(후킹 / 공감유도 / 통념 → 반전 / 핵심(재후킹) / 방법(단계별) / 하나 더 / CTA). 없는 칸은 뺀다.
- 화면은 못 보니까 ( )는 쓰지 않는다.

[영상 정보]
올린 사람: ${m.uploader || "?"} · 조회수: ${m.views || "?"} · 길이: ${m.duration ? Math.round(m.duration) + "초" : "?"}
글(캡션): ${String(m.caption || "").slice(0, 600)}
${x.memo ? `사용자 메모: ${x.memo}` : ""}

[받아쓰기]
${String(x.transcript || "").slice(0, 6000)}

[형식 예시]
${ex}

[답 형식 — 아래 그대로. 설명·코드펜스 없이]
제목) 이 영상 주제를 한 줄로(예: 청년미래적금 2차 신청 꿀팁)
대본구조) 문제해결형 | 혜택강조형 | n가지형 | 통념반전형
후킹유형) 금액 제시 · 부정·경고 · 뉴스·속보 · 조건 제시 · 질문·호기심 · 마감 압박 · 선언·단정 · 가림말 지시형 · 부자 따라가기 · 위로·반전 · 시즌 알림 · 1인칭 사례 · 지목 경고 · 둘 중 하나 · 생활 질문 중 하나
후킹) …
(나머지 칸)
CTA) …
잘된점) 이 대본이 잘 먹힌 이유 한두 줄(후킹 심리, 숫자 위치, CTA 키워드 등)`;
}
function parseStackScript(text, x){
  const v = parseScriptText(text, {})[0];
  if(!v || !v.slots.length){ const e = new Error("형식"); e.code = "invalid_json"; throw e; }
  return {
    title: v.title === "제목 없음" ? "" : v.title, structure: v.structure, hookType: v.hookType, why: v.why,
    text: v.slots.map(s => `${s.slot}) ${s.lines.map(l => l.text).join(" ")}`).join("\n"),
    hook: v.slots[0] ? v.slots[0].lines.map(l => l.text).join(" ") : ""
  };
}


// ── 뷰티(영어) 대본 — 1.12.0 (사용자 10/31 "영어대본 뽑아주는 뷰티탭… 레퍼를 거의 그대로 복붙하듯이 하고 키워드 몇 개만 바꾸면 돼") ──
// 경제 대본 규칙(요체·2030 재테크·코퍼스·숫자 규칙)은 쓰지 않는다. 레퍼 영어 원문을 거의 그대로 두고 주제·사람 키워드만 [내 정보]로 바꾼다.
// 줄마다 { text: 영어, visual: 한국어 화면, ko: 한국어 뜻 }. 답 글 형식은 경제와 같은 '슬롯) 문장 ( 화면 | 뜻: 한국어 )' → parseScriptText 가 읽는다.
const BEAUTY_ME_DEFAULT = `- 이름: Korean Sein / K-Sein / K-jangnyeo (the oldest daughter in a Korean family)
- 채널: K-beauty, face balance(얼굴 균형), real Korean beauty life(리얼 코리아 뷰티 라이프)
- 권위(한 문장으로만): 원래 똥손(clumsy hands)이었는데 많이 배우고 좋아졌다 → 그래서 이제 내 꿀팁(honey tips)을 푼다
- 예쁜 얼굴이 아니라 얼굴 균형(a balanced face)을 잡으려고 10년 넘게 연구했다
- 꿀팁은 step 1, 2, 3… 시리즈로 푼다
- 화면에 내 사진 비포 앤 애프터(before & after)를 넣는다
- 금지: '메이크업 아티스트(makeup artist)'라는 말
- CTA: 응원 댓글(cheering comment)을 남기면 나만 아는 뷰티 시크릿 편지(beauty secret letter 💌)를 보내 준다`;
const beautyMe = () => String(LS.get('sw.beautyMe', '') || '').trim() || BEAUTY_ME_DEFAULT;

// 대본 스택에서 영어 영상만: lang==='en', 또는 받아쓰기·대본 글자가 대부분 영문자
function isEnglishRef(x) {
  const t = [x && x.transcript, x && x.script && x.script.text].filter(Boolean).join(' ');
  if (!t.trim()) return false;
  if (x.lang === 'en') return true;
  if (x.lang && x.lang !== 'en') return false;
  const en = (t.match(/[A-Za-z]/g) || []).length, ko = (t.match(/[가-힣]/g) || []).length;
  return en >= 40 && en > ko * 3;
}
const enWords = (s) => (String(s || '').match(/[A-Za-z0-9'’]+/g) || []).length;
// 1.12.1(11/1 사용자 "뷰티 영어레퍼는 문장구조 한국처럼 나누지 말고 레퍼 그대로 사용하면서 키워드 정도만 바꾸기"):
// 레퍼는 '후킹·문제점 제시·첫 번째' 같은 한국식 칸 대신 원문 문장 순서 그대로 1) 2) 3)… 번호로 넘긴다.
function refSentences(ref) {
  const cut = (t) => (String(t || '').replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+["'’”)\]]*|[^.!?]+$/g) || []).map((x) => x.trim()).filter(Boolean);
  const tr = cut(ref && ref.transcript);
  if (tr.length >= 2) return tr;
  // 받아쓰기에 문장부호가 없으면 칸 정리된 원문에서 칸 이름만 떼고 쓴다
  const tx = cut(String((ref && ref.text) || '').replace(/^[^)\n]{1,30}\)\s*/gm, ' '));
  return tx.length >= tr.length ? tx : tr;
}
function beautyRefPack(x) {
  const m = x.meta || {}, sc = x.script || {};
  return { id: x.id, code: x.code || '', url: x.url || '', title: sc.title || '', views: m.views || '', duration: m.duration || '',
    text: sc.text || '', transcript: x.transcript || '', caption: String(m.caption || '').replace(/\s*다운로드\s+MP4[\s\S]*$/, '').trim().slice(0, 1200) };
}

const BEAUTY_RULES = `[너의 일] 영어 인스타 릴스·쇼츠 대본을 쓴다. 채널은 한국 사람이 영어로 말하는 K-beauty 채널이다.
방식(사용자 지시 그대로): "레퍼를 거의 그대로 복붙하듯이 하고 키워드 몇 개만 바꾸면 돼." "문장구조 한국처럼 나누지 말고 레퍼 그대로 사용하면서 내가 말하고자 하는 키워드 정도만 바꾸기."
1. 한국 대본처럼 후킹·베네핏·문제점 제시·첫 번째·두 번째 같은 칸으로 나누거나 다시 짜지 않는다. [레퍼 원문]의 번호 문장을 그대로 따라간다: 레퍼 1번 → 내 1번, 2번 → 2번…. 문장 수·순서·길이·말투·문장 틀을 그대로 둔다. 합치거나 쪼개거나 순서를 바꾸지 않는다.
2. 바꾸는 것은 내가 말하고자 하는 키워드뿐: 이름·나라·도시·주제·제품군·좋아하는 것 같은 낱말을 [내 정보]와 [이번 주제]의 말로 바꾼다. 키워드가 아닌 나머지 단어는 레퍼 그대로 둔다.
3. 키워드를 바꿔서 문장이 길어지면 그 문장 안에서 덜어 원래 길이에 맞춘다. 영어 수준은 레퍼 그대로(쉬운 단어, 짧은 문장).
4. 없는 사연 지어내기 금지: [내 정보]에 없는 경험·숫자·사실(나이·사는 곳·직업·결혼·돈·제품 이름 등)은 쓰지 않는다. 그런 낱말은 내 정보의 가까운 말로 바꾸고, 바꿀 말이 없는 문장만 빼고 '바꾼 점'에 적는다.
5. 레퍼에 자기 경력·이유를 말하는 문장이 있으면 그 자리의 키워드만 내 권위(원래 똥손 → 배워서 좋아짐)로 바꾼다. 새 문장을 끼워 넣지 않는다. 'makeup artist'라는 말은 절대 쓰지 않는다.
6. 레퍼의 끝 인사·CTA 문장 자리에서 키워드만 바꿔 "Leave a cheering comment → my beauty secret letter 💌"를 넣는다. 레퍼에 그런 문장이 없을 때만 마지막에 CTA) 한 줄을 덧붙인다.
7. 화면요소는 한국어로 짧게. 비포 앤 애프터가 맞는 자리엔 "내 사진 비포 → 애프터"를 넣는다.
8. 문장마다 한국어 뜻을 붙인다(쉬운 말, 자연스러운 존댓말).
9. 영어 문장 안에도, ( ) 화면 칸 안에도 괄호를 또 쓰지 않는다(칸이 깨진다). 칸 이름은 레퍼 문장 번호 그대로 1) 2) 3)…(덧붙인 CTA 한 줄만 'CTA)').`;

const BEAUTY_ALT_RULE = `각 슬롯 줄 바로 아래에, 그 칸만 바꿔 넣을 후보를 "  후보) 방식 | English sentence. ( 화면요소 | 뜻: 한국어 뜻 )" 줄로 붙여. 후킹은 3개, 나머지 칸은 2개씩. 후보도 레퍼 문장 틀을 그대로 두고 키워드·표현만 다르게(방식은 한국어 6자 안팎, 예: 더 짧게·질문형·감탄형), [내 정보] 밖의 사연은 금지.`;

const BEAUTY_FORMAT = `=== 대본 ===
제목) English title (레퍼 제목 틀 그대로)
표지) 영어 1줄 / 영어 2줄
1) 레퍼 1번 문장에서 키워드만 바꾼 English sentence. ( 화면요소 | 뜻: 한국어 뜻 )
  후보) 방식 | English sentence. ( 화면요소 | 뜻: 한국어 뜻 )
2) 레퍼 2번 문장에서 키워드만 바꾼 English sentence. ( 화면요소 | 뜻: 한국어 뜻 )
  후보) 방식 | …
…레퍼 문장 수만큼 번호 그대로
바꾼 점) 레퍼 낱말 → 내 키워드 목록(예: Japan→Korea, Una→K-Sein), 뺀 문장이 있으면 번호와 이유

=== 공통 ===
캡션) English caption 3~5 lines (레퍼 캡션 틀 그대로, 이모지 OK)
해시태그) #english #hashtags 정확히 5개
확인할 것) 찍기 전에 준비할 것(한국어) / 로 구분 (없으면 비움)`;

// 예시: 도쿄 UNA 첫 영상(DcQVJ9lyzaz) 레퍼 → 완성대본 20261031-142204-kbt (사용자가 좋은 예라고 한 것)
const BEAUTY_EX_REF = "1) I will show you real life in Japan.\n2) Hi, I'm Una.\n3) I'm not famous and I'm not rich.\n4) I'm just a normal woman in Tokyo who loves anime and traveling.\n5) Sorry for reading the script.\n6) My English isn't perfect, and I'm super, super shy speaking English to the camera.\n7) To be honest, for 30 years I lived without any big dreams, but recently I found one.\n8) My dream is to become a creator and share real Japanese culture with you.\n9) This is my very first video, yay!\n10) I have no friends yet, but I feel happy if you become my friends.\n11) Thank you for watching.\n12) See you in the next video.";
const BEAUTY_EX_OUT = "=== 대본 ===\n제목) I will show you real Korean beauty life\n표지) K-Sein's real / Korean beauty life 🇰🇷\n1) I will show you real beauty life in Korea. ( 화장대 앞 민낯 클로즈업 + 🇰🇷 | 뜻: 한국의 진짜 뷰티 생활을 보여줄게요. )\n2) Hi, I'm K-Sein. ( 손 흔드는 인사 + 'K-Sein' 큰 자막 | 뜻: 안녕하세요, K-Sein이에요. )\n3) I'm not famous. ( 웃으며 손사래 | 뜻: 유명하지 않아요. )\n4) I'm just a normal K-jangnyeo in Korea who loves K-beauty and face balance. ( 'K-jangnyeo = the oldest daughter' 작은 자막 | 뜻: K뷰티와 얼굴 균형을 좋아하는 한국의 평범한 K장녀예요. )\n5) Sorry for reading the script. ( 대본 종이 들고 웃는 컷 | 뜻: 대본 읽어서 미안해요. )\n6) My English isn't perfect, and I'm super, super shy speaking English to the camera. ( 얼굴 가리는 컷 + 🙈 | 뜻: 영어가 완벽하지 않고, 카메라 앞에서 영어로 말하는 게 너무너무 부끄러워요. )\n7) To be honest, for years I had clumsy hands, but recently I got so much better. ( 내 사진 비포 → 애프터, BEFORE / AFTER 자막 | 뜻: 솔직히 오랫동안 똥손이었는데, 요즘 훨씬 좋아졌어요. )\n8) My dream is to become a creator and share real Korean honey tips with you. ( 꿀팁 노트 펼치기 + 🍯 | 뜻: 제 꿈은 크리에이터가 돼서 진짜 한국 꿀팁을 나누는 거예요. )\n9) This is my very first video, yay! ( 작게 박수 | 뜻: 제 첫 영상이에요, 야호! )\n10) I have no friends yet, but I feel happy if you become my friends. ( 카메라 보고 🫶 | 뜻: 아직 친구가 없지만 여러분이 친구가 돼 주면 행복할 거예요. )\n11) Thank you for watching, and leave a cheering comment for my beauty secret letter. 💌 ( 편지 봉투 열리는 컷 + 댓글창 👇 | 뜻: 봐 줘서 고마워요, 응원 댓글 남기면 뷰티 시크릿 편지 보내 줄게요. )\n12) See you in the next video. ( 손 흔들며 끝 | 뜻: 다음 영상에서 만나요. )\n바꾼 점) Japan→Korea, Una→K-Sein, woman in Tokyo→K-jangnyeo in Korea, anime and traveling→K-beauty and face balance, 30 years without dreams→years of clumsy hands, Japanese culture→Korean honey tips, 11번 끝 인사에 응원 댓글→뷰티 시크릿 편지. 3번 'not rich'는 내 정보에 없어서 그 부분만 뺌.\n\n=== 공통 ===\n캡션) Welcome to K-Sein's real beauty life in Korea! 🇰🇷💄\nThank you for watching my very first video. I was so nervous speaking English to the camera 🙈\nLeave a cheering comment and I'll send you my beauty secret letter 💌\n해시태그) #kbeauty #koreanbeauty #facebalance #ksein #lifeinkorea\n확인할 것) 비포/애프터 내 사진 2장 준비 / 응원 댓글 단 분께 보낼 '뷰티 시크릿 편지' DM 내용 준비";

function beautyRefBlock(ref) {
  if (!ref) return '(레퍼 원문을 못 찾았어요 — 지금 대본의 틀을 그대로 지켜)';
  return [`코드 ${ref.code || '?'}${ref.views ? ` · 조회 ${ref.views}` : ''}${ref.duration ? ` · ${Math.round(ref.duration)}초` : ''}${ref.title ? ` · ${ref.title}` : ''}`,
    (() => { const ss = refSentences(ref); return ss.length ? `[레퍼 원문 — 문장 순서 그대로, 번호 하나 = 문장 하나. 이 번호대로 따라 쓴다]\n${ss.map((x, i) => `${i + 1}) ${x}`).join('\n')}` : ''; })(),
    ref.transcript && !/[.!?]/.test(ref.transcript) ? `[받아쓰기 그대로 — 문장부호 없음, 낱말 확인용]\n${String(ref.transcript).slice(0, 4000)}` : '',
    ref.caption ? `[원래 캡션]\n${ref.caption}` : ''].filter(Boolean).join('\n\n');
}
function buildBeautyPrompt(ref, inp) {
  return `${BEAUTY_RULES}

[내 정보 — 여기 있는 것만 내 이야기로 쓸 수 있다]
${beautyMe()}

[이번 주제·키워드]
${inp.topic || '(따로 없음 — 레퍼 주제를 내 채널, K-beauty·얼굴 균형으로만 바꿔)'}

[더 넣을 말]
${inp.note || '(없음)'}

[예시 — 레퍼(DcQVJ9lyzaz, 도쿄 UNA 첫 영상) 원문 → 문장 그대로 두고 키워드만 바꾼 대본. 바꾸는 정도와 형식만 참고해(예시엔 후보 줄을 뺐지만 너는 넣어)]
레퍼:
${BEAUTY_EX_REF}

바꾼 대본:
${BEAUTY_EX_OUT}

[답 형식 — 아래 글 형식 그대로, 한 버전만. JSON·코드펜스·설명 없이]
${BEAUTY_FORMAT}

${BEAUTY_ALT_RULE}

[레퍼런스 — 이 영상을 거의 그대로 따라 쓴다]
${beautyRefBlock(ref)}`;
}
function buildBeautyRevisePrompt(sc, instruction, ref) {
  return `${BEAUTY_RULES}

[내 정보 — 여기 있는 것만 내 이야기로 쓸 수 있다]
${beautyMe()}

[할 일] 아래 영어 대본을 사용자 요청대로 고쳐. 요청하지 않은 부분은 그대로 두고, 레퍼 번호 문장 틀은 계속 지킨다(한국식 칸으로 다시 나누지 않는다).
사용자 요청: ${instruction}

[지금 대본]
${scriptText(sc)}

[답 형식 — 아래 글 형식 그대로, 한 버전만. JSON·코드펜스·설명 없이]
${BEAUTY_FORMAT}

${BEAUTY_ALT_RULE}

[레퍼런스]
${beautyRefBlock(ref)}`;
}
function buildBeautyAltsPrompt(sc) {
  return `${BEAUTY_RULES}

[내 정보]
${beautyMe()}

[주문] 아래 영어 대본의 칸마다, 바꿔 넣을 후보를 만들어. 칸 순서대로 ${sc.slots.length}개 칸 전부.
- 1번 칸: 서로 다른 방식으로 4개. 나머지 칸: 3개씩.
- 레퍼 문장 틀은 그대로 두고 키워드·표현만 다르게, 쉬운 영어. 앞 칸에서 이어지고 뒤 칸으로 넘어가야 한다. [내 정보] 밖의 사연·숫자 금지, 'makeup artist' 금지.
- 줄마다 화면요소(한국어)와 ko(한국어 뜻)를 적어.
JSON 배열만, 칸 순서대로: [{"slot":"칸 이름","alts":[{"label":"방식(한국어 6자 안팎)","lines":[{"text":"English sentence","visual":"화면요소","ko":"한국어 뜻"}]}]}]

[대본]
${scriptText(sc)}`;
}
function beautyChecks(sc) {
  const said = sc.slots.map((s) => s.lines.map((l) => l.text).join(' ')).join(' ');
  const words = enWords(said);
  const sents = (said.match(/[^.!?]+[.!?]*/g) || []).filter((x) => x.trim()).length;
  const hook = sc.slots[0] ? sc.slots[0].lines.map((l) => l.text).join(' ') : '';
  const hookW = enWords(hook);
  const noKo = sc.slots.reduce((n, s) => n + s.lines.filter((l) => !l.ko).length, 0);
  const ma = /make-?up\s+artist/i.test(said);
  const kor = /[가-힣]/.test(said);
  const rw = sc.input && sc.input.refWords, rs = sc.input && sc.input.refSents;
  const nLines = sc.slots.reduce((n, s) => n + s.lines.length, 0);
  const near = rw ? Math.abs(words - rw) / rw : 0;
  return [
    { k: `영어 ${words}단어${rw ? ` · 레퍼 ${rw}` : ''}`, c: !rw ? 'ok' : near <= 0.25 ? 'ok' : near <= 0.5 ? 'warn' : 'bad', tip: '레퍼와 비슷한 길이' },
    { k: `문장 ${rs ? nLines : sents}개${rs ? ` · 레퍼 ${rs}` : ''}`, c: !rs ? 'ok' : Math.abs(nLines - rs) <= 1 ? 'ok' : 'warn', tip: '레퍼 문장 수 그대로' },
    { k: `후킹 ${hookW}단어`, c: hookW >= 3 && hookW <= 14 ? 'ok' : 'warn', tip: '짧게 한 문장' },
    { k: ma ? "'makeup artist' 금지" : '금지어 0', c: ma ? 'bad' : 'ok' },
    { k: kor ? '영어 칸에 한글 있음' : '영어 ✔', c: kor ? 'warn' : 'ok' },
    { k: noKo ? `뜻 빠짐 ${noKo}줄` : '한국어 뜻 ✔', c: noKo ? 'warn' : 'ok' },
  ];
}
// 답을 읽은 뒤: 뷰티 표시·레퍼 출처·CTA 딱지
function beautyDecorate(vs, inp) {
  vs.forEach((v) => {
    v.genre = 'beauty'; if (inp.source) v.source = inp.source;
    v.ctaKeyword = '💌'; v.topic = inp.topic || v.topic || ''; v.input = inp;
  });
  return vs;
}


// ── Claude 호출 ───────────────────────────────────────────
const claudeKey = () => LS.get('mb.claudeKey', '');
function client() { return new Anthropic({ apiKey: claudeKey(), dangerouslyAllowBrowser: true, maxRetries: 1 }); }

// ── 열쇠 없이: 맥북 Claude에 맡기기 (1.6.0 기본) ─────────────
// 앱이 <아이디어뇌>/맥북요청/<id>.json 을 '대기'로 올리면, 맥북(launchd com.newlywedtech.sowonclaude → 도구/소원_맥북답변.py)이
// 10초 안에 집어 '처리중' → claude(구독)로 답을 써서 '완료'(text)로 바꾼다. 앱은 폴더 목록의 sha 만 보다가 바뀌면 읽고, 받은 파일은 지운다.
// 맥북 Claude 사용량 한도에 걸리면 '한도대기'(retryAt) → 그 시각 뒤 맥북이 다시 시도한다.
const macDir = () => SW.cfg().dir.split('/').filter(Boolean)[0] + '/맥북요청';
const macPoll = () => LS.get('mb.macPoll', 8000);
const KIND_LABEL = { 대본: '대본을', 다듬기: '대본을 다듬어', 후킹: '후킹 후보를', 바꾸기: '이 칸의 후보를', 주제: '주제를', 블로그: '블로그 글과 전자책을', 정리: '대본 칸을', 검토: '대본 검토를' };
const fmtSec = (s) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${pad(s % 60)}초`);
function macErr(m) { const e = new Error(m); e.code = 'mac'; return e; }
function abortErr() { const e = new Error('aborted'); e.name = 'AbortError'; return e; }
function phaseToast() { let last = ''; return (m, phase) => { if (phase && phase !== last) { last = phase; toast(m); } }; }   // 토스트는 단계가 바뀔 때만
async function macRead(path) {
  const meta = await SW.gh(`${repoFile(path)}?ref=${encodeURIComponent(SW.cfg().branch)}&t=${Date.now()}`);
  let raw = meta.content; if (!raw && meta.size > 0) raw = (await SW.gh(`${SW.repoPath()}/git/blobs/${meta.sha}`)).content;
  return { sha: meta.sha, data: JSON.parse(SW.b64decode(raw || '') || '{}') };
}
async function macWrite(path, data, sha, message) {
  return SW.gh(repoFile(path), { method: 'PUT', body: { message, branch: SW.cfg().branch, content: SW.b64encode(JSON.stringify(data, null, 2) + '\n'), ...(sha ? { sha } : {}) } });
}
async function macAsk(kind, prompt, model, effort, { signal, say, resume, onSent } = {}) {
  if (!SW.cfg().token) throw macErr('설정 ①에 GitHub 열쇠가 있어야 맥북에 보낼 수 있어요');
  if (!navigator.onLine) throw macErr('인터넷이 연결돼야 맥북에 보낼 수 있어요');
  const tell = (m, phase) => { if (say) say(m, phase); };
  let id, path, knownSha = null;
  if (resume && resume.id) { id = resume.id; path = resume.path || `${macDir()}/${id}.json`; }
  else {
    id = SW.makeId(new Date()); path = `${macDir()}/${id}.json`;
    tell('맥북에 보내는 중…', 'sent');
    const req = { version: 1, id, at: localISO(), kind, model, effort, status: '대기', prompt,
      note: '소원저장소 앱이 Claude 열쇠 없이 보낸 요청. 맥북 도구/소원_맥북답변.py 가 답을 쓰고, 앱이 읽은 뒤 지운다' };
    if (onSent) onSent({ id, path, kind });   // 보내는 도중에 앱이 꺼져도 이어받을 수 있게 먼저 남긴다
    let res;
    try { res = await macWrite(path, req, null, `소원저장소: ${kind} 요청 ${id}`); }
    catch (e) { const err = macErr(`맥북에 보내지 못했어요: ${e.message || e}`); err.keep = true; throw err; }   // keep: 화면이 닫히며 끊긴 걸 수도 있으니 이어받기 표시는 남긴다
    knownSha = res && res.content ? res.content.sha : null;
  }
  const t0 = resume && resume.at ? resume.at : Date.now();
  const sleep = (ms) => new Promise((res, rej) => {
    if (signal && signal.aborted) { rej(abortErr()); return; }
    const t = setTimeout(res, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(abortErr()); }, { once: true });
  });
  let last = { status: '대기' };
  tell('맥북이 받기를 기다리는 중…', 'wait');
  try {
    for (;;) {
      await sleep(macPoll());
      let r;
      try {
        const ls = await SW.gh(`${repoFile(macDir())}?ref=${encodeURIComponent(SW.cfg().branch)}&t=${Date.now()}`);   // 목록만(작다) — 내 파일 sha 가 바뀌었을 때만 읽는다
        const f = (Array.isArray(ls) ? ls : []).find((x) => x.name === `${id}.json`);
        if (!f) { const err = macErr('맥북에 보낸 요청 파일이 사라졌어요. 다시 눌러 주세요'); err.gone = true; throw err; }
        if (f.sha !== knownSha) { r = await macRead(path); knownSha = r.sha; last = r.data || last; }
      } catch (e) { if (e.code === 'mac') throw e; if (e.status === 404) { const err = macErr('맥북에 보낸 요청 파일이 사라졌어요. 다시 눌러 주세요'); err.gone = true; throw err; } continue; }   // 잠깐 끊긴 건 다음 폴링에
      const d = last; const sec = Math.round((Date.now() - t0) / 1000);
      if (d.status === '완료' && d.text) {
        SW.gh(repoFile(path), { method: 'DELETE', body: { message: `소원저장소: ${kind} 받음 ${id}`, branch: SW.cfg().branch, sha: knownSha } }).catch(() => { /* 못 지우면 맥북이 2시간 뒤 치운다 */ });
        return d.text;
      }
      if (d.status === '실패') throw macErr(d.error ? `맥북에서 실패했어요: ${d.error}` : '맥북에서 실패했어요. 다시 눌러 주세요');
      if (d.status === '취소') throw abortErr();
      if (d.status === '한도대기') tell(`맥북 Claude 사용량 한도예요. ${d.retryAt ? d.retryAt + '에' : '잠시 뒤'} 맥북이 다시 시도해요 (이 화면을 닫아도 돼요)`, 'limit');
      else if (d.status === '처리중') tell(`맥북 Claude가 ${KIND_LABEL[kind] || '답을'} 쓰는 중… ${fmtSec(sec)}`, 'run');
      else if (sec >= 150) tell(`맥북이 아직 안 받았어요 (${fmtSec(sec)}). 맥북이 켜져 있는지 확인해 주세요`, 'late');
      else tell(`맥북이 받기를 기다리는 중… ${fmtSec(sec)}`, 'wait');
      if (sec > 40 * 60) throw macErr('40분이 지나도 답이 안 왔어요. 맥북이 켜져 있는지 확인하고 다시 눌러 주세요');
    }
  } catch (e) {
    if (isAbort(e)) {   // 그만 → 맥북이 아직 안 시작했으면 '취소'로 바꿔 둔다(시작했어도 결과는 버린다)
      macRead(path).then((r) => (['대기', '한도대기'].includes(r.data.status) ? macWrite(path, { ...r.data, status: '취소' }, r.sha, `소원저장소: ${kind} 취소 ${id}`) : null)).catch(() => { /* 무시 */ });
    }
    throw e;
  }
}
function parseJSON(text) {
  const t = String(text || '').trim();
  try { return JSON.parse(t); } catch { /* 아래로 */ }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (fence) { try { return JSON.parse(fence[1]); } catch { /* 아래로 */ } }
  const i = Math.min(...['{', '['].map((c) => { const k = t.indexOf(c); return k < 0 ? Infinity : k; }));
  const j = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (i < Infinity && j > i) { try { return JSON.parse(t.slice(i, j + 1)); } catch { /* 아래로 */ } }
  const e = new Error('형식'); e.code = 'invalid_json'; throw e;
}
function textOf(msg) { return (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(''); }
function check(msg) {
  if (msg.stop_reason === 'refusal') { const e = new Error('refused'); e.code = 'refused'; throw e; }
  if (msg.stop_reason === 'max_tokens') { const e = new Error('cut'); e.code = 'cut'; throw e; }
}
// 대본·다듬기: Fable 5.1, 스트리밍(오래 생각함), 거절되면 서버가 다른 모델로 넘기도록 fallbacks
async function askBest(prompt, { signal, onLen, say, kind, resume, onSent } = {}) {
  if (!claudeKey()) return macAsk(kind || '대본', prompt, M_BEST, 'high', { signal, say, resume, onSent });
  let n = 0;
  const stream = client().beta.messages.stream({
    model: M_BEST, max_tokens: 32000, output_config: { effort: 'high' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    messages: [{ role: 'user', content: prompt }],
  }, { signal });
  stream.on('text', (d) => { n += d.length; if (onLen) onLen(n); });
  const msg = await stream.finalMessage();
  check(msg); return textOf(msg);
}
function versionsFrom(text, inp) {
  let vs = parseScriptText(text, inp);
  if (!vs.length) { try { const j = normalize(parseJSON(text), inp); if (j.slots.length) vs = [j]; } catch { /* 아래로 */ } }
  if (!vs.length) { const e = new Error('형식'); e.code = 'invalid_json'; throw e; }
  return vs;
}
async function askMid(prompt, o = {}) {
  if (!claudeKey()) return parseJSON(await macAsk(o.kind || '후킹', prompt, M_MID, 'low', o));
  const msg = await client().beta.messages.create({
    model: M_MID, max_tokens: o.maxTokens || 4000, output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    messages: [{ role: 'user', content: prompt }],
  });
  check(msg); return parseJSON(textOf(msg));
}
async function askQuick(prompt, o = {}) {
  if (!claudeKey()) return parseJSON(await macAsk(o.kind || '주제', prompt, M_QUICK, 'low', o));
  const msg = await client().messages.create({ model: M_QUICK, max_tokens: 1024, messages: [{ role: 'user', content: prompt }] });
  check(msg); return parseJSON(textOf(msg));
}
async function askText(prompt, model, effort, o = {}) {
  if (!claudeKey()) return macAsk(o.kind || '정리', prompt, model, effort, o);
  const msg = await client().beta.messages.create({
    model, max_tokens: 8000, output_config: { effort }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    messages: [{ role: 'user', content: prompt }],
  });
  check(msg); return textOf(msg);
}
function errMsg(e) {
  if (e && e.code === 'mac') return e.message;
  if (e && e.code === 'invalid_json') return '대본 형식이 깨져서 왔어요. 한 번만 다시 눌러 주세요.';
  if (e && e.code === 'refused') return '이 내용은 대본으로 못 만들었어요. 표현을 바꿔서 다시 시도해 주세요.';
  if (e && e.code === 'cut') return '대본이 너무 길어져서 잘렸어요. 대강 대본을 줄이거나 길이를 짧게 골라 주세요.';
  if (e instanceof Anthropic.AuthenticationError) return 'Claude 열쇠가 틀렸어요. 설정 ④에서 다시 넣어 주세요.';
  if (e instanceof Anthropic.PermissionDeniedError) return '이 열쇠로는 이 모델을 쓸 수 없어요. Claude 콘솔에서 열쇠 권한을 확인해 주세요.';
  if (e instanceof Anthropic.RateLimitError) return '요청이 잠깐 몰렸어요. 1분 뒤에 다시 눌러 주세요.';
  if (e instanceof Anthropic.BadRequestError) return /credit/i.test(e.message || '') ? 'Claude 크레딧이 부족해요. 콘솔 Billing에서 충전해 주세요.' : `요청이 거절됐어요 (${e.message || 400})`;
  if (e instanceof Anthropic.APIConnectionError) return '인터넷 연결을 확인해 주세요.';
  if (e instanceof Anthropic.APIError) return `Claude 서버 오류 ${e.status || ''}. 조금 뒤에 다시 눌러 주세요.`;
  return '연결이 잠깐 끊겼어요. 다시 눌러 주세요.';
}
const isAbort = (e) => e instanceof Anthropic.APIUserAbortError || (e && e.name === 'AbortError');

// ── 완성대본 저장 (GitHub <아이디어뇌>/대본/YYYY-MM.json) ──────
let sq = LS.get('mb.sq', []);              // 아직 못 올린 작업
let scache = LS.get('mb.scache', {});       // { 'YYYY-MM': { entries, sha } }
let sflushing = false;
const scriptDir = () => { const d = SW.cfg().dir.replace(/\/+$/, ''); return (d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : d) + '/대본'; };
const sFile = (month) => `${SW.repoPath()}/contents/${scriptDir().split('/').filter(Boolean).map(encodeURIComponent).join('/')}/${month}.json`;
const monthOfAt = (at) => at.slice(0, 7);
function months() {
  const out = []; const d = new Date(); let m = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  while (m >= FIRST_MONTH && out.length < 24) { out.push(m); const [y, mo] = m.split('-').map(Number); m = mo === 1 ? `${y - 1}-12` : `${y}-${pad(mo - 1)}`; }
  return out;
}
async function sLoad(month) {
  let meta;
  try { meta = await SW.gh(`${sFile(month)}?ref=${encodeURIComponent(SW.cfg().branch)}&t=${Date.now()}`); }
  catch (e) { if (e.status === 404) return { entries: [], sha: null }; throw e; }
  let raw = meta.content;
  if (!raw && meta.size > 0) raw = (await SW.gh(`${SW.repoPath()}/git/blobs/${meta.sha}`)).content;
  const data = JSON.parse(SW.b64decode(raw || '') || '{}');
  return { entries: Array.isArray(data.entries) ? data.entries : [], sha: meta.sha };
}
async function sSave(month, entries, sha, message) {
  const body = { version: 1, month, note: '소원저장소 앱이 쌓는 완성 대본. 슬롯 형식은 아이디어뇌/README.md', entries };
  const res = await SW.gh(sFile(month), { method: 'PUT', body: { message, branch: SW.cfg().branch, content: SW.b64encode(JSON.stringify(body, null, 2) + '\n'), ...(sha ? { sha } : {}) } });
  return res.content.sha;
}
function sApply(entries, ops) {
  const list = entries.map((e) => ({ ...e }));
  for (const op of ops) {
    if (op.op === 'add') { const i = list.findIndex((e) => e.id === op.entry.id); if (i >= 0) list[i] = op.entry; else list.push(op.entry); }
    else if (op.op === 'edit') { const t = list.find((e) => e.id === op.id); if (t) Object.assign(t, op.patch); }
    else if (op.op === 'del') { const i = list.findIndex((e) => e.id === op.id); if (i >= 0) list.splice(i, 1); }
  }
  return list.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}
function persistS() { LS.set('mb.sq', sq); LS.set('mb.scache', scache); }
async function sFlush() {
  if (sflushing || !SW.cfg().token || !sq.length || !navigator.onLine) { renderScripts(); return; }
  sflushing = true;
  try {
    for (const month of [...new Set(sq.map((o) => o.month))].sort()) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const ops = sq.filter((o) => o.month === month); if (!ops.length) break;
        const f = await sLoad(month);
        const entries = sApply(f.entries, ops);
        try {
          const d = new Date();
          const sha = await sSave(month, entries, f.sha, `대본 ${ops.length}건 (${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())})`);
          sq = sq.filter((o) => !ops.includes(o)); scache[month] = { entries, sha }; persistS(); break;
        } catch (e) { if ((e.status === 409 || e.status === 422) && attempt < 2) continue; throw e; }
      }
    }
  } catch (e) { toast(`대본 올리기 실패: ${e.message || e}`); }
  finally { sflushing = false; renderScripts(); }
}
async function sRefresh() {
  if (!SW.cfg().token || !navigator.onLine) return;
  try { for (const m of months()) { const f = await sLoad(m); scache[m] = f; } persistS(); renderScripts(); }
  catch { /* 조용히: 다음에 다시 */ }
}
function allScripts() {
  const map = new Map();
  Object.values(scache).forEach((f) => (f.entries || []).forEach((e) => map.set(e.id, { ...e })));
  sq.forEach((op) => {
    if (op.op === 'add') map.set(op.entry.id, { ...op.entry, _wait: true });
    else if (op.op === 'edit') { const t = map.get(op.id); if (t) Object.assign(t, op.patch, { _wait: true }); }
    else if (op.op === 'del') map.delete(op.id);
  });
  return [...map.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}
function sPut(entry) { sq = sq.filter((o) => !(o.op === 'add' && o.entry.id === entry.id)); sq.push({ op: 'add', month: monthOfAt(entry.createdAt), entry }); persistS(); renderScripts(); sFlush(); }
function sDel(entry) { sq = sq.filter((o) => !(o.op === 'add' && o.entry.id === entry.id)); sq.push({ op: 'del', month: monthOfAt(entry.createdAt), id: entry.id }); persistS(); renderScripts(); sFlush(); }

// ── 저장소 글 읽기·쓰기 (블로그 확장용) ────────────────────
const repoFile = (path) => `${SW.repoPath()}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
async function ghReadText(path) {
  const meta = await SW.gh(`${repoFile(path)}?ref=${encodeURIComponent(SW.cfg().branch)}&t=${Date.now()}`);
  let raw = meta.content;
  if (!raw && meta.size > 0) raw = (await SW.gh(`${SW.repoPath()}/git/blobs/${meta.sha}`)).content;
  return SW.b64decode(raw || '');
}
// 통합 대본 코퍼스: 하루 한 번 저장소에서 읽어 필요한 칸만 휴대폰에 담는다(실패해도 대본 만들기는 그대로).
const CORPUS_PATH = '아이디어뇌/대본스택/통합코퍼스.json';
function corpusFromCache() { const c = LS.get('mb.corpus', null); if (c && Array.isArray(c.refs) && !CORPUS_REFS.length) CORPUS_REFS = c.refs; return c; }
async function loadCorpus() {
  const c = corpusFromCache();
  if (c && c.day === today() && CORPUS_REFS.length) return CORPUS_REFS.length;
  if (!SW.cfg().token || !navigator.onLine) return CORPUS_REFS.length;
  try {
    const refs = corpusSlim(JSON.parse(await Promise.race([ghReadText(CORPUS_PATH), new Promise((_, rej) => setTimeout(() => rej(new Error('시간 초과')), 15000))])));
    if (refs.length) { CORPUS_REFS = refs; LS.set('mb.corpus', { day: today(), refs }); }
  } catch (e) { /* 404·시간 초과 → 34편+스택만 */ }
  return CORPUS_REFS.length;
}
async function ghWriteText(path, text, message) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let sha = null;
    try { sha = (await SW.gh(`${repoFile(path)}?ref=${encodeURIComponent(SW.cfg().branch)}&t=${Date.now()}`)).sha; } catch (e) { if (e.status !== 404) throw e; }
    try { await SW.gh(repoFile(path), { method: 'PUT', body: { message, branch: SW.cfg().branch, content: SW.b64encode(text), ...(sha ? { sha } : {}) } }); return; }
    catch (e) { if ((e.status === 409 || e.status === 422) && attempt < 2) continue; throw e; }
  }
}

// ── 녹화한 대본 → 블로그 초안 + 노션 전자책 → 확장 ──────────
let expandCtl = null;
async function expandScript(x) {
  if (!SW.cfg().token) { toast('설정 ①에 GitHub 열쇠를 넣어 주세요'); SW.openSettings(); return; }
  if (!navigator.onLine) { toast('인터넷이 연결돼야 만들 수 있어요'); return; }
  S.expandBusy = x.id; S.expandMsg = '블로그 규칙 문서 읽는 중…'; renderSheet();
  expandCtl = new AbortController();
  try {
    const docs = [];
    for (const [name, path, heads] of EXPAND_DOCS) {
      try { const t = await ghReadText(path); docs.push({ name, text: heads ? pickSections(t, heads) : t }); }
      catch (e) { if (e.status !== 404) throw e; }
    }
    S.expandMsg = claudeKey() ? 'Fable이 블로그 글과 전자책을 쓰는 중… 2~4분' : '맥북에 보내는 중…'; renderSheet();
    const sayX = (m) => { S.expandMsg = m; const el = $('#expandMsg'); if (el) el.textContent = m; };
    const text = await askBest(buildExpandPrompt(x, docs), { signal: expandCtl.signal, kind: '블로그', say: sayX, onLen: (n) => sayX(`쓰는 중… ${n}자`) });
    const r = parseExpand(text);
    S.expandMsg = '저장소에 넣는 중…'; renderSheet();
    const day = today(); const slug = slugOf(x.topic || x.title);
    const base = `네이버블로그/자동초안/${day}/초안0_`;
    const blogPath = `${base}대본_${slug}.txt`, ebookPath = `${base}자료_${slug}전자책.txt`, mdPath = `캐러셀/무료자료_${day}_${slug}.md`;
    const msg = `대본 확장: 블로그·전자책 ${slug}`;
    await ghWriteText(blogPath, `${stripEmoji(r.blogTitle)}

${r.blogBody.trim()}
`, msg);
    await ghWriteText(ebookPath, `${stripEmoji(r.ebookTitle)}

${mdToEditor(r.ebookMd)}
`, msg);
    await ghWriteText(mdPath, r.ebookMd.trim() + '\n', msg);
    const pin = '소원저장소 앱에서 녹화한 대본으로 만든 글 — 확장 목록 맨 위에 띄움\n';
    await ghWriteText(blogPath.replace(/\.txt$/, '.상단고정'), pin, msg);
    await ghWriteText(ebookPath.replace(/\.txt$/, '.상단고정'), pin, msg);
    const cur = allScripts().find((s) => s.id === x.id) || x;
    const clean = { ...cur }; delete clean._wait;
    sPut({ ...clean, status: (cur.status || '초안') === '초안' ? '촬영완료' : cur.status, updatedAt: localISO(),
      expand: { at: localISO(), blogTitle: stripEmoji(r.blogTitle), blogBody: r.blogBody, ebookTitle: stripEmoji(r.ebookTitle), ebookMd: r.ebookMd, checks: r.checks, blogPath, ebookPath, mdPath } });
    toast('확장에 넣었어요. 맥북이 켜져 있으면 5분 안에 목록 맨 위에 떠요');
  } catch (e) { if (!isAbort(e)) toast(e && e.status ? `저장소 오류: ${e.message}` : errMsg(e)); }
  finally { S.expandBusy = null; S.expandMsg = ''; expandCtl = null; renderSheet(); }
}
function expandHtml(x) {
  const busy = S.expandBusy === x.id;
  const e = x.expand;
  let h = `<div class="sc-box sc-expand"><b>녹화했으면 · 블로그 확장에 넣기</b>`;
  if (busy) return h + `<div class="sc-busy"><div class="pbar"><i></i></div><p id="expandMsg">${esc(S.expandMsg)}</p><button class="ghost-btn" type="button" data-act="expandStop">그만</button></div></div>`;
  if (e) {
    h += `<p class="hint small">✔ ${esc(e.at.slice(5, 10).replace('-', '/'))} ${esc(e.at.slice(11, 16))}에 넣었어요. 확장 목록 맨 위(${esc(e.blogPath.split('/')[2])})에 떠요.</p>
      <ul class="sc-files"><li>블로그: ${esc(e.blogTitle)}</li><li>전자책: ${esc(e.ebookTitle)}</li></ul>
      ${e.checks && e.checks.length ? `<div class="sc-box warn"><b>올리기 전에 확인</b><ul>${e.checks.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
      <div class="sc-btns"><button class="ghost-btn" type="button" data-act="copyEbook">전자책 복사(노션용)</button><button class="ghost-btn" type="button" data-act="copyBlog">블로그 글 복사</button></div>
      <button class="ghost-btn" type="button" data-act="expand">다시 만들기 <span class="tier">Fable 5.1</span></button>`;
  } else {
    h += `<p class="hint small">이 대본으로 네이버 블로그 글과 노션 전자책(댓글${x.ctaKeyword ? ` '${esc(x.ctaKeyword)}'` : ''} 자료)을 만들어 크롬 확장 목록 맨 위에 넣어요. 블로그 규칙 문서는 저장소 최신본을 읽어요.</p>
      <button class="aqua-btn small" type="button" data-act="expand">📝 블로그·전자책 만들어 확장에 넣기 <span class="tier">Fable 5.1</span></button>`;
  }
  return h + '</div>';
}

// ── 대본 스택 (아이디어뇌/대본스택/스택.json 한 파일) ──────────
// 앱: 링크를 '대기'로 넣는다 → 맥북 도구/대본스택_받기.py 가 영상을 받아 받아쓰기('전사완료')
// → 앱이 Sonnet으로 대본 칸 정리('정리완료') → 대본 만들기 레퍼런스(STACK_REFS)로 쓴다.
const stackPath = () => SW.cfg().dir.split('/').filter(Boolean)[0] + '/대본스택/스택.json';
let rstack = LS.get('mb.rstack', []);       // 마지막으로 읽은 스택
let rq = LS.get('mb.rq', []);               // 아직 못 올린 작업 [{op:'add'|'edit'|'del', ...}]
let rflushing = false, rloading = false, rsorting = false;
const R = { filter: '전체', openId: null, confirm: false, pasteOpen: false };
function rApply(entries, ops) {
  const list = entries.map((e) => ({ ...e }));
  for (const op of ops) {
    if (op.op === 'add') { if (!list.some((e) => e.id === op.entry.id)) list.push(op.entry); }
    else if (op.op === 'edit') { const t = list.find((e) => e.id === op.id); if (t) Object.assign(t, op.patch); }
    else if (op.op === 'del') { const i = list.findIndex((e) => e.id === op.id); if (i >= 0) list.splice(i, 1); }
  }
  return list;
}
async function rLoad() {
  try {
    const meta = await SW.gh(`${repoFile(stackPath())}?ref=${encodeURIComponent(SW.cfg().branch)}&t=${Date.now()}`);
    let raw = meta.content; if (!raw && meta.size > 0) raw = (await SW.gh(`${SW.repoPath()}/git/blobs/${meta.sha}`)).content;
    const d = JSON.parse(SW.b64decode(raw || '') || '{}');
    return { entries: Array.isArray(d.entries) ? d.entries : [], sha: meta.sha };
  } catch (e) { if (e.status === 404) return { entries: [], sha: null }; throw e; }
}
function rView() { return rApply(rstack, rq).sort((a, b) => (a.at < b.at ? 1 : -1)); }
function rSetRefs() {
  STACK_REFS = rView().filter((x) => x.status === '정리완료' && x.script && x.script.text)
    .map((x, i) => ({ n: `스택${i + 1}`, title: `${x.script.title || x.meta?.uploader || '레퍼런스'}${x.meta && x.meta.views ? ` · 조회 ${x.meta.views}` : ''}`, structure: x.script.structure || '문제해결형', text: x.script.text }));
}
function rPersist() { LS.set('mb.rstack', rstack); LS.set('mb.rq', rq); rSetRefs(); }
async function rFlush() {
  if (rflushing || !rq.length || !SW.cfg().token || !navigator.onLine) { renderRefs(); return; }
  rflushing = true;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const ops = rq.slice(); const f = await rLoad(); const entries = rApply(f.entries, ops);
      const body = { version: 1, note: '소원저장소 대본 스택 — 링크(대기) → 맥북 받아쓰기(전사완료) → 앱 대본 정리(정리완료). 사람이 읽는 판은 레퍼런스_대본스택.md', entries };
      try {
        await SW.gh(repoFile(stackPath()), { method: 'PUT', body: { message: `대본 스택 ${ops.length}건`, branch: SW.cfg().branch, content: SW.b64encode(JSON.stringify(body, null, 2) + '\n'), ...(f.sha ? { sha: f.sha } : {}) } });
        rq = rq.filter((o) => !ops.includes(o)); rstack = entries; rPersist(); break;
      } catch (e) { if ((e.status === 409 || e.status === 422) && attempt < 2) continue; throw e; }
    }
  } catch (e) { toast(`대본 스택 올리기 실패: ${e.message || e}`); }
  finally { rflushing = false; renderRefs(); }
}
async function rRefresh() {
  if (rloading || !SW.cfg().token || !navigator.onLine) { renderRefs(); return; }
  rloading = true;
  try { const f = await rLoad(); rstack = f.entries; rPersist(); } catch { /* 조용히 */ }
  finally { rloading = false; renderRefs(); }
  await rFlush(); rSortPending();
}
function rEdit(id, patch) { rq.push({ op: 'edit', id, patch }); rPersist(); renderRefs(); rFlush(); }
// 10/11: 받기 실패는 다시 대기로(맥북이 다시 받음), 정리 실패는 오류만 지워 바로 다시 정리
function rRetryAll() {
  const todo = rView().filter((x) => x.status !== '정리완료');
  if (!todo.length) { toast('다시 시도할 게 없어요. 전부 정리완료예요'); return; }
  let get = 0, sort = 0;
  for (const x of todo) {
    if (x.status === '실패') { rq.push({ op: 'edit', id: x.id, patch: { status: '대기', error: '' } }); get++; }
    else if (x.status === '전사완료') { if (x.sortError) rq.push({ op: 'edit', id: x.id, patch: { sortError: '' } }); sort++; }
    else get++;   // 대기: 맥북이 다음 동기화 때 받음
  }
  if (R.filter === '실패') R.filter = '전체';
  rPersist(); renderRefs();
  toast([sort ? (claudeKey() ? `${sort}개 지금 정리해요` : `${sort}개는 맥북이 다음 동기화 때 정리해요`) : '', get ? `${get}개는 맥북이 다음 동기화 때 받아요` : ''].filter(Boolean).join(' · '));
  rFlush().then(() => rSortPending(true));
}
const shortcode = (u) => (String(u).match(/instagram\.com\/(?:[^/]+\/)?(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/) || String(u).match(/(?:shorts\/|youtu\.be\/|v=)([A-Za-z0-9_-]{6,})/) || String(u).match(/tiktok\.com\/.*\/video\/(\d+)/) || [])[1] || '';
function rAdd(url, memo) {
  url = String(url || '').trim().match(/https?:\/\/\S+/)?.[0] || '';
  if (!url || !/instagram\.com|youtube\.com|youtu\.be|tiktok\.com/.test(url)) { toast('인스타·유튜브 쇼츠·틱톡 링크를 넣어 주세요'); return false; }
  const clean = url.replace(/[?&](igsh|igshid|stkn|utm_[a-z]+|si)=[^&]*/g, '').replace(/[?&]$/, '');
  const code = shortcode(clean);
  if (code && rView().some((x) => x.code === code)) { toast('이미 스택에 있는 영상이에요'); return false; }
  const now = new Date();
  rq.push({ op: 'add', entry: { id: SW.makeId(now), at: localISO(now), url: clean, code, memo: memo || '', status: '대기' } });
  rPersist(); renderRefs(); rFlush();
  toast('스택에 쌓았어요. 맥북이 받아쓰고 대본까지 써서 완성대본에 쌓아요 (5~7분)'); return true;
}
// 받아쓰기가 끝난 것을 Sonnet으로 대본 칸 정리 (열쇠가 있을 때, 한 번에 하나씩)
let rSortAll = false;   // 10/11: '전부 다시 시도'는 정리 중이어도 끝나면 남은 것까지 이어서
async function rSortPending(all) {
  if (all) rSortAll = true;
  if (rsorting || !claudeKey()) return;
  const todo = rView().filter((x) => x.status === '전사완료' && x.transcript && !x.sortError).slice(0, rSortAll ? 99 : 3);
  rSortAll = false;
  if (!todo.length) return;
  rsorting = true; renderRefs();
  for (const x of todo) {
    try {
      const text = await askText(buildStackPrompt(x), M_MID, 'medium');
      rEdit(x.id, { status: '정리완료', script: parseStackScript(text, x), sortedAt: localISO() });
    } catch (e) { rEdit(x.id, { sortError: errMsg(e) }); }
  }
  rsorting = false; renderRefs();
  if (rSortAll) rSortPending();
}
function rStatusLabel(x) {
  if (x.status === '대기') return '맥북 받는 중';
  if (x.status === '전사완료') return x.sortError ? '정리 실패' : (claudeKey() ? '정리 중' : '맥북 정리 중');
  if (x.status === '정리완료') return '정리완료';
  if (x.status === '실패') return '받기 실패';
  return x.status || '';
}
function renderRefs() {
  const box = $('#refList'); if (!box) return;
  const all = rView(); rSetRefs();
  const cnt = $('#refCount'); if (cnt) cnt.textContent = all.length ? String(all.length) : '';
  const groups = { '전체': all, '정리완료': all.filter((x) => x.status === '정리완료'), '진행 중': all.filter((x) => ['대기', '전사완료'].includes(x.status)), '실패': all.filter((x) => x.status === '실패' || x.sortError) };
  $('#refFilter').innerHTML = Object.keys(groups).filter((k) => k === '전체' || groups[k].length).map((k) => `<button class="chip${k === R.filter ? ' is-on' : ''}" type="button" data-f="${k}" aria-pressed="${k === R.filter}">${k} ${groups[k].length}</button>`).join('');
  const rb = $('#refRetryAll'); if (rb) { const n = all.filter((x) => x.status !== '정리완료').length; rb.textContent = n ? `↻ 안 끝난 것 전부 다시 시도 (${n})` : '↻ 전부 다시 시도'; }
  const list = groups[R.filter] || all;
  if (!list.length) { box.innerHTML = `<div class="empty"><b>📼</b>${all.length ? '여기엔 아직 없어요' : '좋았던 릴스 링크를 위에 붙여넣고 스택에 쌓아 보세요'}</div>`; }
  else box.innerHTML = list.map((x) => {
    const m = x.meta || {}; const sc = x.script || {};
    const who = [m.uploader ? '@' + m.uploader : '', m.views ? `조회 ${m.views}` : ''].filter(Boolean).join(' · ') || x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 34);
    const st = x.sortError && x.status === '전사완료' ? '실패' : x.status;
    return `<button class="ref-card" type="button" data-id="${esc(x.id)}">
      <span class="bar"><span>${fmtDate(x.at)} · ${esc(who)}</span><span class="rs rs-${esc(st)}">${esc(rStatusLabel(x))}</span></span>
      <span class="in"><span class="hk">${esc(sc.hook || (x.transcript ? String(x.transcript).slice(0, 50) + '…' : x.memo || '받아쓰기를 기다리는 중'))}</span>
      ${sc.title ? `<span class="ti">${esc(sc.title)}</span>` : ''}
      ${sc.structure ? `<span class="chips"><span class="tag">${esc(sc.structure)}</span>${sc.hookType ? `<span class="tag used">${esc(sc.hookType)}</span>` : ''}</span>` : ''}
      ${x._wait ? '<span class="tag wait">⏳ 올리는 중</span>' : ''}</span></button>`;
  }).join('');
  if (R.openId && $('#refSheet').open) renderRefSheet();
  renderBeautyRefs();
}
function renderRefSheet() {
  const x = rView().find((r) => r.id === R.openId); const dlg = $('#refSheet');
  if (!x) { if (dlg.open) dlg.close(); R.openId = null; return; }
  const m = x.meta || {}; const sc = x.script || {};
  $('#refSheetTitle').textContent = sc.title || (m.uploader ? '@' + m.uploader : '레퍼런스');
  const failed = x.status === '실패' || x.sortError;
  $('#refSheetBody').innerHTML = `
    <div class="chips"><span class="rs rs-${esc(x.sortError ? '실패' : x.status)}">${esc(rStatusLabel(x))}</span>${sc.structure ? `<span class="tag">${esc(sc.structure)}</span>` : ''}${sc.hookType ? `<span class="tag used">${esc(sc.hookType)}</span>` : ''}${m.views ? `<span class="tag">조회 ${esc(m.views)}</span>` : ''}${m.likes ? `<span class="tag">좋아요 ${esc(m.likes)}</span>` : ''}</div>
    <a class="link-btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">영상 열기 ↗</a>
    ${x.memo ? `<p class="hint">내 메모: ${esc(x.memo)}</p>` : ''}
    ${failed ? `<div class="sc-box warn"><b>${x.status === '실패' ? '맥북이 영상을 못 받았어요' : '대본 정리가 안 됐어요'}</b><div>${esc(x.error || x.sortError || '')}</div></div>` : ''}
    ${sc.text ? `<div class="ref-raw">${esc(sc.text)}</div>${sc.why ? `<div class="sc-box"><b>잘된 점</b>${esc(sc.why)}</div>` : ''}` : ''}
    ${x.transcript ? `<div class="sc-box"><details><summary>받아쓰기 원문 보기</summary><div class="cap">${esc(x.transcript)}</div></details></div>` : ''}
    ${(x.status === '실패' || x.status === '대기' || R.pasteOpen) ? `<div class="sc-box"><b>받아쓰기 직접 넣기</b><p class="hint small">맥북이 못 받으면 영상 자막을 여기 붙여넣어도 돼요.</p><label class="sr-only" for="refPasteText">받아쓰기</label><textarea id="refPasteText" class="paper" rows="5" placeholder="영상에서 말한 내용 붙여넣기"></textarea><button class="ghost-btn" type="button" data-act="rPaste">이걸로 정리하기 <span class="tier">Sonnet</span></button></div>` : ''}
    <div class="sc-btns">
      ${sc.text ? '<button class="aqua-btn small" type="button" data-act="rCopy">대본 복사</button>' : ''}
      ${x.transcript ? '<button class="ghost-btn" type="button" data-act="rResort">다시 정리 <span class="tier">Sonnet</span></button>' : ''}
      ${x.status === '실패' ? '<button class="ghost-btn" type="button" data-act="rRetry">맥북에 다시 받기</button>' : ''}
    </div>
    <div class="sc-btns">${R.confirm ? '<button class="danger-btn" type="button" data-act="rReallyDel">정말 지우기</button><button class="ghost-btn" type="button" data-act="rCancelDel">남겨 두기</button>' : '<button class="ghost-btn" type="button" data-act="rDel">스택에서 지우기</button>'}</div>`;
  if (!dlg.open) dlg.showModal();
}
async function onRefSheetClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const x = rView().find((r) => r.id === R.openId); if (!x) return;
  const act = b.dataset.act;
  if (act === 'rCopy') copyText(`${x.script.title ? '제목) ' + x.script.title + '\n' : ''}대본구조: ${x.script.structure} · 후킹: ${x.script.hookType}\n${x.script.text}\n링크) ${x.url}`, '대본');
  else if (act === 'rRetry') { rEdit(x.id, { status: '대기', error: '' }); toast('맥북이 다음 동기화 때 다시 받아요'); }
  else if (act === 'rResort') { rEdit(x.id, { status: '전사완료', sortError: '', script: null }); rSortPending(); toast('다시 정리하는 중…'); }
  else if (act === 'rPaste') {
    const t = ($('#refPasteText').value || '').trim(); if (t.length < 30) { toast('조금 더 길게 붙여넣어 주세요'); return; }
    rEdit(x.id, { status: '전사완료', transcript: t, transcriptBy: '직접', error: '', sortError: '', script: null }); R.pasteOpen = false; rSortPending();
  }
  else if (act === 'rDel') { R.confirm = true; renderRefSheet(); }
  else if (act === 'rCancelDel') { R.confirm = false; renderRefSheet(); }
  else if (act === 'rReallyDel') { R.confirm = false; R.openId = null; $('#refSheet').close(); rq.push({ op: 'del', id: x.id }); rPersist(); renderRefs(); rFlush(); toast('지웠어요'); }
}

// ── 상태 ─────────────────────────────────────────────────
const S = {
  current: LS.get('sw.current', null), editing: false,
  attached: new Set(LS.get('sw.attached', [])),
  scFilter: '전체', scQ: '', scOpenAll: LS.get('sw.scOpenAll', true), openId: null, sheetEditing: false, sheetConfirm: false,
  hooks: null, hooksBusy: false, hooksMsg: '', revBusy: false, sugg: {}, alts: LS.get('sw.alts', []),
  genre: LS.get('sw.genre', 'econ') === 'beauty' ? 'beauty' : 'econ', bRef: LS.get('sw.bRef', ''), bcFilter: '전체', bcQ: '',   // 1.12.0 경제 / 뷰티(영어)
};
if (S.alts.length) S.current = S.alts[LS.get('sw.altIdx', 0)] || S.alts[0];
function persistCur() {
  LS.set('sw.current', S.current);
  const i = S.alts.indexOf(S.current);
  if (i >= 0) { LS.set('sw.alts', S.alts); LS.set('sw.altIdx', i); } else { S.alts = []; LS.set('sw.alts', []); }
}
const ideas = () => SW.entries();

// ── 대본 만들기 폼 ────────────────────────────────────────
function fillSelect(id, opts, val) { $(id).innerHTML = opts.map((o) => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join(''); }
function readForm() {
  return { topic: $('#mTopic').value.trim(), rough: $('#mRough').value.trim(), facts: $('#mFacts').value.trim(),
    struct: $('#mStruct').value, hook: $('#mHook').value, tone: $('#mTone').value, len: $('#mLen').value, cta: $('#mCta').value.trim().replace(/['"]/g, '') };
}
function saveForm() { LS.set('sw.form', readForm()); renderMoreHint(); }
function renderMoreHint() {
  const n = S.attached.size, f = ($('#mFacts') && $('#mFacts').value.trim()) ? 1 : 0;
  const h = $('#moreHint'); if (h) h.textContent = [n ? `메모 ${n}개 붙음` : '', f ? '숫자 있음' : ''].filter(Boolean).join(' · ');
}
function openMore() { const d = $('.sc-more'); if (d) d.open = true; }
function renderAttach() {
  renderMoreHint();
  const box = $('#attachList'); if (!box) return;
  const pool = ideas().filter((x) => S.attached.has(x.id) || !(x.used && x.used.length)).slice(0, 30);
  if (!pool.length) { box.innerHTML = '<p class="hint">말하기로 쌓은 메모가 여기 떠요.</p>'; return; }
  box.innerHTML = pool.map((x) => `<label><input type="checkbox" data-id="${esc(x.id)}"${S.attached.has(x.id) ? ' checked' : ''}><span>${x.kind ? `<span class="tag">${esc(x.kind)}</span> ` : ''}${esc(String(x.text).slice(0, 80))}${String(x.text).length > 80 ? '…' : ''}</span></label>`).join('');
}
function renderKeyHint() {
  const has = !!claudeKey(); const beauty = S.genre === 'beauty';
  $('#genBtn').innerHTML = `${beauty ? '영어 대본 뽑기' : '대본 뽑기'} <span class="tier">${has ? 'Fable 5.1' : 'Fable · 맥북'}</span>`;
  $('#genBtn').disabled = !!genCtl || (beauty && !beautyRef());
}
function setBusy(on, text) { $('#genBusy').hidden = !on; $('#genBtn').disabled = on || (S.genre === 'beauty' && !beautyRef()); if (text) $('#genBusyText').textContent = text; }

// ── 1.12.0 뷰티(영어) 대본 만들기: 영어 레퍼 하나 고르기 → 거의 그대로 + 키워드만 바꾸기 ──
const beautyRefs = () => rView().filter(isEnglishRef);   // 최신 먼저
const beautyRef = () => (S.bRef ? beautyRefs().find((x) => x.id === S.bRef) : null) || null;
function readBeautyForm() {
  const x = beautyRef(); const ref = x ? beautyRefPack(x) : null;
  return { genre: 'beauty', topic: $('#bTopic').value.trim(), note: $('#bNote').value.trim(), refId: x ? x.id : '',
    source: ref ? { code: ref.code, url: ref.url } : null, refWords: ref ? enWords(ref.transcript || ref.text.replace(/^[^)\n]{1,30}\)/gm, '')) : 0, refSents: ref ? refSentences(ref).length : 0 };
}
function saveBeautyForm() { LS.set('sw.bform', { topic: $('#bTopic').value, note: $('#bNote').value }); }
function renderBeautyRefs() {
  const box = $('#bRefList'); if (!box) return;
  const list = beautyRefs();
  if (!list.length) box.innerHTML = '<p class="hint">영어 레퍼런스가 아직 없어요. 레퍼런스 › 대본 스택에 영어 영상 링크를 쌓으면 여기 떠요.</p>';
  else box.innerHTML = list.map((x) => {
    const sc = x.script || {}, m = x.meta || {};
    const head = sc.hook || String(x.transcript || '').replace(/\s+/g, ' ').slice(0, 70);
    const sub = [fmtDate(x.at), x.code, m.views ? `조회 ${m.views}` : '', m.duration ? `${Math.round(m.duration)}초` : ''].filter(Boolean).join(' · ');
    return `<label><input type="radio" name="bRef" value="${esc(x.id)}"${x.id === S.bRef ? ' checked' : ''}><span><b lang="en">${esc(head)}</b><br><small>${esc(sub)}${sc.title ? ` · ${esc(sc.title)}` : ''}</small></span></label>`;
  }).join('');
  const h = $('#bRefHint'); if (h) h.textContent = beautyRef() ? '' : (list.length ? '레퍼런스를 하나 골라야 뽑을 수 있어요' : '');
  renderKeyHint();
}
function renderGenre() {
  const beauty = S.genre === 'beauty';
  document.querySelectorAll('#genrePick [data-genre]').forEach((b) => { const on = b.dataset.genre === S.genre; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  $('#econMake').hidden = beauty; $('#beautyMake').hidden = !beauty;
  renderBeautyRefs();
}
function setGenre(g) { S.genre = g === 'beauty' ? 'beauty' : 'econ'; LS.set('sw.genre', S.genre); showErr(''); renderGenre(); }
function currentPrompt() {   // 프롬프트 복사(맥북이 꺼져 있을 때)
  if (S.genre === 'beauty') { const x = beautyRef(); return x ? buildBeautyPrompt(beautyRefPack(x), readBeautyForm()) : ''; }
  return buildPrompt(readForm(), ideas().filter((y) => S.attached.has(y.id)));
}
async function generateBeauty() {
  const x = beautyRef(); saveBeautyForm();
  if (!x) { toast('영어 레퍼런스를 하나 골라 주세요'); return; }
  showErr('');
  if (!claudeKey() && !SW.cfg().token) { showErr('설정 ①에 GitHub 열쇠가 있어야 맥북에 보낼 수 있어요. 아니면 아래 "프롬프트 복사"로 Claude 앱에 붙여 넣고 답을 "답 붙여넣기"에 넣어 주세요.', true); return; }
  const inp = readBeautyForm();
  await runGen(buildBeautyPrompt(beautyRefPack(x), inp), inp, []);
}
function showErr(msg, withCopy) {
  const b = $('#genErr');
  if (!msg) { b.hidden = true; b.innerHTML = ''; return; }
  b.hidden = false;
  b.innerHTML = `<b>잠깐</b><div>${esc(msg)}</div>${withCopy ? '<div class="sc-btns"><button class="ghost-btn" type="button" data-act="openKey">설정 열기</button><button class="ghost-btn" type="button" data-act="copyPrompt">프롬프트 복사</button></div>' : ''}`;
}
let genCtl = null;
async function generate() {
  if (S.genre === 'beauty') return generateBeauty();
  const inp = readForm(); saveForm();
  if (!inp.topic && !inp.rough) { toast('주제나 대강 대본 중 하나는 적어 주세요'); return; }
  const att = ideas().filter((x) => S.attached.has(x.id));
  showErr('');
  corpusFromCache(); loadCorpus();   // 기다리지 않는다 — 이미 담긴 것으로 바로 프롬프트(다음 번엔 새것)
  if (!claudeKey() && !SW.cfg().token) { showErr('설정 ①에 GitHub 열쇠가 있어야 맥북에 보낼 수 있어요. 아니면 아래 "프롬프트 복사"로 Claude 앱에 붙여 넣고 답을 "답 붙여넣기"에 넣어 주세요.', true); return; }
  await runGen(buildPrompt(inp, att), inp, att.map((x) => x.id));
}
// 대본 뽑기 실행. 열쇠 없이 맥북에 보낸 요청은 sw.macGen 에 남겨, 앱을 닫았다 열어도 이어서 기다린다(resume).
async function runGen(prompt, inp, ideaIds, resume) {
  genCtl = new AbortController(); let keep = false;
  const mac = !claudeKey();
  const beauty = inp && inp.genre === 'beauty';
  setBusy(true, mac ? (resume ? '맥북에 보낸 대본을 이어서 기다리는 중…' : '맥북에 보내는 중…') : beauty ? 'Fable이 영어 대본을 쓰는 중… 1~2분쯤 걸려요' : 'Fable이 대본을 생각하는 중… 1~3분쯤 걸려요');
  try {
    const text = await askBest(prompt, { signal: genCtl.signal, kind: '대본', resume,
      onLen: (n) => { $('#genBusyText').textContent = beauty ? `영어 대본 쓰는 중… ${n}자` : `두 버전 쓰는 중… ${n}자`; },
      say: (m) => { $('#genBusyText').textContent = m; },
      onSent: (req) => LS.set('sw.macGen', { ...req, inp, ideaIds, at: Date.now() }) });
    const vs = versionsFrom(text, inp);
    if (beauty) beautyDecorate(vs, inp);
    vs.forEach((v) => { v.ideaIds = ideaIds; });
    setCurrent(vs[0], vs);
    $('#resultWin').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    keep = !!(e && e.keep);
    if (resume && e && e.gone) { /* 이어받을 요청이 이미 없어졌으면 조용히 */ }
    else if (!isAbort(e)) showErr(errMsg(e));
  }
  finally { setBusy(false); genCtl = null; if (!keep) LS.set('sw.macGen', null); }
}
function setCurrent(sc, alts) {
  S.current = sc; S.editing = false; S.hooks = null; S.slotAlts = null;
  if (alts) S.alts = alts;
  persistCur(); renderResult(); prefetchAll();
}

// ── 칸 후보 (10/25 사용자 "처음 제작할 때 여러 개를 만들어 — 목록 열면 기다리지 않고 바로") ──
// 후보는 대본을 뽑는 답 안에 '후보)' 줄로 같이 와서 sc.slotAlts[si] 에 들어 있다(build_block parseScriptText). 버튼은 그걸 바로 연다.
// 후보가 없는 대본(1.10.4 전에 만든 것·완성대본에서 다시 연 것·맥북 매일 대본·Fable 이 후보 줄을 빼먹은 것)은
// 화면에 뜨는 순간 조용히 Sonnet 한 번으로 모든 칸 후보를 만들어 둔다(열쇠 없으면 맥북, 요청 id 를 대본에 남겨 앱을 닫았다 열어도 이어받음).
// 10/25 사용자 "누르면 만드는 게 아니라 이미 만들어져 있어야" — 누를 때 기다리는 건 그 사이에 눌렀을 때뿐.
const PREFETCH = new WeakMap();   // sc → 진행 중인 약속 (localStorage 에 안 남게 밖에 둠)
function slotAltsReady(sc, si) { const l = sc && sc.slotAlts && sc.slotAlts[si]; return Array.isArray(l) && l.length > 0; }
function parseAltList(raw, slot, n) {
  return (Array.isArray(raw) ? raw : []).map((h) => ({
    label: String((h && (h.label || h.hookType)) || '').trim(),
    lines: (Array.isArray(h && h.lines) ? h.lines : (h && h.text ? [{ text: h.text, visual: '' }] : []))
      .map((l) => Object.assign({ text: String((l && l.text) || '').trim(), visual: String((l && l.visual) || '').trim() || (slot.lines[0] ? slot.lines[0].visual : '') }, l && l.ko ? { ko: String(l.ko).trim() } : {})).filter((l) => l.text),
  })).filter((h) => h.lines.length).slice(0, n);
}
function prefetchSlotAlts(sc, retry) {
  if (!sc || sc.example || !Array.isArray(sc.slots) || !sc.slots.length) return Promise.resolve();
  if (PREFETCH.has(sc)) return PREFETCH.get(sc);
  const need = sc.slots.map((_, i) => i).filter((i) => !slotAltsReady(sc, i));
  if (!need.length) return Promise.resolve();
  const say = (m) => { S.slotMsg = m; const el = $('#slotMsg'); if (el) el.textContent = m; };
  const keep = () => { if (S.alts.includes(sc) || S.current === sc) persistCur(); };
  const old = sc.slotAltsReq;   // 열쇠 없이 맥북에 보내 둔 요청 — 40분 안이면 이어받는다
  const resume = old && old.id && !claudeKey() && Date.now() - (old.at || 0) < 40 * 60 * 1000 ? old : null;
  if (!resume && old) { delete sc.slotAltsReq; keep(); }
  const pr = (async () => {
    try {
      const res = await askMid(sc.genre === 'beauty' ? buildBeautyAltsPrompt(sc) : `${RULES}\n\n[주문] 아래 대본의 칸마다, 바꿔 넣을 후보를 만들어. 칸 순서대로 ${sc.slots.length}개 칸 전부.\n- 첫 칸(후킹): 서로 다른 후킹 유형으로 6개, 각 공백 빼고 16~20자, label 은 후킹 유형 이름. 다음 칸과 이어져야 한다.\n- 나머지 칸: 서로 다른 방식(숫자 앞세우기·질문·상황 묘사·비교·경고 등)으로 4개씩. 그 칸의 역할은 그대로, 앞 칸에서 자연스럽게 이어지고 뒤 칸으로 넘어가야 한다. 줄 수는 지금 그 칸과 같거나 ±1, 한 줄은 공백 빼고 40자 안쪽. 줄마다 화면요소도 적어.\n- 공통: 요체, 대본 속 숫자·사실만 쓰고 새 숫자는 만들지 마. 지금 문장을 그대로 베끼지 마.\nJSON 배열만, 칸 순서대로: [{"slot":"칸 이름","alts":[{"label":"방식·유형(6자 안팎)","lines":[{"text":"문장","visual":"화면요소"}]}]}]\n\n[대본]\n${scriptText(sc)}`, { kind: '바꾸기', say, maxTokens: 8000, resume, onSent: (req) => { sc.slotAltsReq = { id: req.id, path: req.path, at: Date.now() }; keep(); } });
      delete sc.slotAltsReq;
      const arr = Array.isArray(res) ? res : (res && Array.isArray(res.slots) ? res.slots : []);
      const byName = new Map(arr.map((x) => [String((x && x.slot) || '').replace(/\)$/, '').trim(), x]));
      const out = Object.assign({}, sc.slotAlts || {});
      need.forEach((i) => {
        const slot = sc.slots[i]; const hit = (arr[i] && Array.isArray(arr[i].alts)) ? arr[i] : byName.get(slot.slot);
        const list = parseAltList(hit && hit.alts, slot, i === 0 ? 6 : 4);
        if (list.length) out[i] = list;
      });
      sc.slotAlts = out; keep();
    } catch (err) {
      if (err && err.gone && resume && !retry) { delete sc.slotAltsReq; keep(); PREFETCH.delete(sc); return prefetchSlotAlts(sc, true); }   // 이어받을 파일이 없어졌으면 새로 한 번
      if (!isAbort(err)) sc.slotAltsErr = errMsg(err);
      if (!(err && err.keep)) { delete sc.slotAltsReq; keep(); }
    }
    finally { PREFETCH.delete(sc); if (S.current === sc && !S.editing) renderResult(); }
  })();
  PREFETCH.set(sc, pr); if (S.current === sc && !S.editing) renderResult();   // 버튼에 ⏳
  return pr;
}
async function prefetchAll() {   // 지금 보는 버전 먼저, 그다음 다른 버전 차례로(맥북은 한 번에 하나씩). 후보가 이미 있으면 아무것도 안 한다
  const list = [S.current].concat(S.alts.filter((v) => v !== S.current)).filter(Boolean);
  for (const v of list) { try { await prefetchSlotAlts(v); } catch { /* 각자 기록 */ } }
}

// ── 결과 화면 ────────────────────────────────────────────
const EXAMPLE = {
  example: true,
  title: 'S&P500 아무거나 사지 마세요. ETF 고르는 기준 총정리',
  cover: ['S&P500', '아무거나 사지 마세요'], structure: '문제해결형', hookType: '부정·경고',
  why: '인기 대본 3번을 이 앱 형식으로 옮긴 예시예요. 위에 주제를 적고 "대본 뽑기"를 누르면 여기가 바뀌어요.',
  slots: [
    { slot: '후킹', lines: [{ text: 'S&P 500 아무거나 사는 거 아니시죠?', visual: '큰 🤔 + 흠…' }] },
    { slot: '베네핏 - 주제', lines: [{ text: 'S&P 500 똑똑하게 사는 꿀팁', visual: 'S&P500 ETF 로고 3개 나란히' }] },
    { slot: '공감유도 or 문제점 제시', lines: [{ text: '검색하면 엄청 많이 나오는데, 아무거나 사면 똑같이 투자해도 나만 수백만 원 손해 볼 수 있어요.', visual: '검색 결과 캡처 + 😭' }] },
    { slot: '문제해결', lines: [{ text: '수익률, 추적오차율, 배당 규모 이렇게 기준 두고 고르시면 되는데,', visual: '비교표 캡처에 빨간 박스' }, { text: '제일 똑똑하게 사는 방법까지 싹 다 정리해 놨으니까', visual: '정리 문서 흐리게 + 목차 글씨' }] },
    { slot: 'CTA', lines: [{ text: "팔로우하고 댓글에 '500' 남겨 주세요.", visual: '⌨️ 키보드 + 📈' }] },
  ],
  ctaKeyword: '500', caption: '', hashtags: [], needCheck: [], usedIdeaIds: [], topic: '', input: {},
};
function phoneHtml(sc) { return `<div class="sc-phone" aria-hidden="true"><div class="t">${(sc.cover || []).map((c) => `<span>${esc(c)}</span>`).join('')}</div><div class="ph">사진 자리</div><div class="b">${sc.genre === 'beauty' ? 'K-Sein' : '신혼테크'}</div></div>`; }
function slotsHtml(sc, editing, swapBtn) {
  return `<div class="sc-slots">${sc.slots.map((s, si) => {
    const cls = si === 0 ? ' hook' : /cta/i.test(s.slot) ? ' cta' : '';
    const busy = S.slotBusy === si, open = S.slotAlts && S.slotAlts.si === si;
    const ready = slotAltsReady(sc, si), waiting = !ready && PREFETCH.has(sc);
    const btn = swapBtn ? `<button class="mini-btn" type="button" data-act="${open ? 'slotClose' : 'slotAlts'}" data-si="${si}" data-ready="${ready ? 1 : 0}" aria-expanded="${!!open}" title="${ready ? '후보가 준비돼 있어요' : waiting ? '후보 준비 중' : ''}">${open ? '닫기' : `${si === 0 ? '후킹 ' : ''}바꾸기 ${waiting ? '⏳' : ready ? '' : '<span class="tier">Sonnet</span>'}`}</button>` : '';
    return `<div class="sc-slot${cls}${open ? ' is-open' : ''}"><div class="sc-slot-name">${esc(s.slot)})${btn}</div>
      ${busy ? `<div class="sc-busy in-slot"><div class="pbar"><i></i></div><p id="slotMsg">${esc(S.slotMsg || '후보 뽑는 중…')}</p></div>` : ''}
      ${open ? `<div class="sc-box in-slot"><b>${si === 0 ? '후킹' : '이 칸'} 후보 · 누르면 바뀌어요</b><div class="sc-hooks">${S.slotAlts.list.map((h, i) => `<button type="button" data-act="useSlotAlt" data-i="${i}"><em>${esc(h.label)}</em>${h.lines.map((l) => `<span class="alt-line">${esc(l.text)}${l.ko ? `<small class="ko">${esc(l.ko)}</small>` : ''}${l.visual ? `<small>( ${esc(l.visual)} )</small>` : ''}</span>`).join('')}</button>`).join('')}</div></div>` : ''}
      ${s.lines.map((l, li) => (editing
        ? `<div class="sc-line"><textarea class="paper" data-si="${si}" data-li="${li}" data-f="text">${esc(l.text)}</textarea>${sc.genre === 'beauty' ? `<textarea class="paper v" data-si="${si}" data-li="${li}" data-f="ko" placeholder="한국어 뜻">${esc(l.ko || '')}</textarea>` : ''}<textarea class="paper v" data-si="${si}" data-li="${li}" data-f="visual" placeholder="화면요소">${esc(l.visual)}</textarea></div>`
        : `<div class="sc-line"><div class="say"${sc.genre === 'beauty' ? ' lang="en"' : ''}>${esc(l.text)}</div>${l.ko ? `<div class="ko">${esc(l.ko)}</div>` : ''}${l.visual ? `<div class="vis">( ${esc(l.visual)} )</div>` : ''}</div>`)).join('')}
    </div>`;
  }).join('')}</div>`;
}
function checksHtml(sc) { return `<div class="sc-checks">${(sc.genre === 'beauty' ? beautyChecks(sc) : analyze(sc)).map((c) => `<span class="ck ${c.c}"${c.tip ? ` title="${esc(c.tip)}"` : ''}>${esc(c.k)}</span>`).join('')}</div>`; }
function extrasHtml(sc) {
  let h = '';
  if (sc.needCheck && sc.needCheck.length) h += `<div class="sc-box warn"><b>올리기 전에 공식 원문으로 확인</b><ul>${sc.needCheck.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
  if (sc.caption) h += `<div class="sc-box"><b>캡션</b><div class="cap">${esc(sc.caption)}</div>${sc.hashtags && sc.hashtags.length ? `<div class="tags">${esc(sc.hashtags.join(' '))}</div>` : ''}</div>`;
  return h;
}
// 1.8.0 맥북 도구/대본_매일하나.py 가 매일 1편 뽑은 대본: 어느 레퍼런스/트렌드에서 왔는지 + 줄별 출처표 + 유사도
function sourceHtml(x) {
  const s = x.source; if (!x.auto || !s) return '';
  const where = s.kind === '레퍼런스'
    ? `레퍼런스 ${s.refUrl ? `<a href="${esc(s.refUrl)}" target="_blank" rel="noopener noreferrer">${esc(s.refCode || '링크')}</a>` : esc(s.refCode || '')} ${esc(s.refTitle || '')}${s.refViews ? ` · 조회 ${esc(s.refViews)}` : ''}`
    : `오늘 이슈 ⭐${esc(String(s.trendRank || '?'))}위 ${esc(s.trendTitle || '')}${s.trendAt ? ` (${esc(s.trendAt)} 수집)` : ''}`;
  const sim = x.sim ? `유사도 최고 ${Math.round((x.sim.max || 0) * 100)}% · 50%↑ ${Math.round((x.sim.share50 || 0) * 100)}% → ${x.sim.pass ? '통과' : '⚠️ 미달'}` : '';
  const rows = Array.isArray(x.sourceTable) && x.sourceTable.length
    ? `<details class="sc-srctable"><summary>줄별 출처표 ${x.sourceTable.length}</summary><table>${x.sourceTable.map((r) => `<tr><td>${esc(r.slot || '')}</td><td>${esc(r.line || '')}</td><td>${esc(r.ref || '')}</td><td>${esc(r.how || '')}</td></tr>`).join('')}</table></details>` : '';
  return `<div class="sc-box sc-src"><b>🤖 맥북이 오늘 뽑은 대본 · 어디서 왔나</b><div>${where}</div>${x.basis ? `<div class="hint small">근거 · ${esc(x.basis)}</div>` : ''}${sim ? `<div class="hint small">${sim}</div>` : ''}${x.readPath ? `<div class="hint small">읽기판 · ${esc(x.readPath)}</div>` : ''}${rows}</div>`;
}
function headHtml(sc, sub) {
  return `<div class="sc-head">${phoneHtml(sc)}<div class="sc-head-main">
    <div class="chips"><span class="tag">${esc(sc.structure || '구조')}</span><span class="tag used">${esc(sc.hookType || '후킹')}</span>${sc.ctaKeyword ? `<span class="tag">댓글 '${esc(sc.ctaKeyword)}'</span>` : ''}${sc.example ? '<span class="tag wait">예시</span>' : ''}</div>
    <h3>${esc(sc.title)}</h3>${sub ? `<p class="hint">${esc(sub)}</p>` : ''}</div></div>`;
}
function renderResult() {
  const sc = S.current || EXAMPLE;
  $('#resultTitle').textContent = sc.example ? '♡ example_script.txt' : '♡ new_script.txt';
  const ed = S.editing && !sc.example;
  const alts = !sc.example && S.alts && S.alts.length > 1 ? S.alts : null;
  $('#resultBody').innerHTML = `
    ${alts ? `<div class="chips sc-alts" role="group" aria-label="버전">${alts.map((v, i) => `<button class="chip${v === sc ? ' is-on' : ''}" type="button" data-act="alt" data-i="${i}" aria-pressed="${v === sc}">${esc(v.label || '버전 ' + (i + 1))}</button>`).join('')}</div>` : ''}
    ${headHtml(sc, sc.why)}
    ${checksHtml(sc)}
    ${slotsHtml(sc, ed, !ed && !sc.example)}
    ${extrasHtml(sc)}
    ${sc.example ? '' : `
    <label class="lab" for="revText">다듬기 <small>${sc.genre === 'beauty' ? '예: 더 짧게, 2번째 칸은 레퍼 문장 그대로' : '예: 더 짧게, 후킹을 조건 제시로, 숫자 줄여서'}</small></label>
    <textarea id="revText" class="paper" rows="2" placeholder="고치고 싶은 점을 적어요">${esc(LS.get('sw.rev', ''))}</textarea>
    ${S.revBusy ? '<div class="sc-busy"><div class="pbar"><i></i></div><p id="revBusyText">Fable이 다듬는 중… 1~2분</p><button class="ghost-btn" type="button" data-act="revStop">그만</button></div>' : '<button class="ghost-btn" type="button" data-act="revise">다듬기 <span class="tier">Fable 5.1</span></button>'}
    <div class="sc-btns">
      ${ed ? '<button class="aqua-btn small" type="button" data-act="editDone">고친 거 반영</button><button class="ghost-btn" type="button" data-act="editCancel">취소</button>'
           : '<button class="aqua-btn small" type="button" data-act="save">★ 완성대본에 저장</button><button class="ghost-btn" type="button" data-act="edit">직접 고치기</button>'}
      <button class="ghost-btn" type="button" data-act="copyFull">대본 복사</button>
      <button class="ghost-btn" type="button" data-act="copySay">자막만 복사</button>
      <button class="ghost-btn" type="button" data-act="regen">다시 뽑기</button>
    </div>`}`;
  const rv = $('#revText'); if (rv) rv.addEventListener('input', (e) => LS.set('sw.rev', e.target.value));
}
let revCtl = null;
async function onResultClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const sc = S.current; if (!sc) return;
  const act = b.dataset.act;
  if (act === 'alt') { const v = S.alts[+b.dataset.i]; if (v) { S.current = v; S.editing = false; S.hooks = null; S.slotAlts = null; persistCur(); renderResult(); } return; }
  if (act === 'copyFull') copyText(scriptText(sc), '대본');
  else if (act === 'copySay') copyText(scriptText(sc, 'say'), '자막');
  else if (act === 'regen') generate();
  else if (act === 'edit') { S.editing = true; renderResult(); }
  else if (act === 'editCancel') { S.editing = false; renderResult(); }
  else if (act === 'editDone') {
    $('#resultBody').querySelectorAll('textarea[data-si]').forEach((t) => { sc.slots[+t.dataset.si].lines[+t.dataset.li][t.dataset.f] = t.value.trim(); });
    sc.slots.forEach((s) => { s.lines = s.lines.filter((l) => l.text); }); sc.slots = sc.slots.filter((s) => s.lines.length);
    S.editing = false; persistCur(); renderResult(); toast('반영했어요');
  }
  else if (act === 'save') saveCurrent();
  else if (act === 'slotClose') { S.slotAlts = null; renderResult(); }
  else if (act === 'slotAlts') {
    const si = +b.dataset.si; const slot = sc.slots[si]; if (!slot) return;
    if (!slotAltsReady(sc, si)) {
      S.slotBusy = si; S.slotMsg = PREFETCH.has(sc) ? '후보 준비 중… 거의 다 됐어요' : '이 대본엔 후보가 같이 안 와서 지금 뽑는 중…'; renderResult();
      delete sc.slotAltsErr; await prefetchSlotAlts(sc);
      S.slotBusy = null;
      if (S.current !== sc) { renderResult(); return; }
      if (!slotAltsReady(sc, si)) { toast(sc.slotAltsErr || '후보를 못 받았어요'); renderResult(); return; }
    }
    S.slotAlts = { si, list: sc.slotAlts[si] }; renderResult();
  }
  else if (act === 'useSlotAlt') {
    const a = S.slotAlts, h = a && a.list[+b.dataset.i], slot = a && sc.slots[a.si]; if (!h || !slot) return;
    const before = { label: '전 문장', lines: slot.lines.map((l) => Object.assign({ text: l.text, visual: l.visual || '' }, l.ko ? { ko: l.ko } : {})) };
    slot.lines = h.lines.map((l) => Object.assign({ text: l.text, visual: l.visual }, l.ko ? { ko: l.ko } : {}));
    if (a.si === 0 && h.label) sc.hookType = h.label;
    const rest = a.list.filter((x) => x !== h && x.label !== '전 문장');
    sc.slotAlts = Object.assign({}, sc.slotAlts || {}, { [a.si]: [before].concat(rest) });
    S.slotAlts = null; persistCur(); renderResult(); toast(a.si === 0 ? '후킹을 바꿨어요' : `${slot.slot} 칸을 바꿨어요`);
  }
  else if (act === 'revStop') { if (revCtl) revCtl.abort(); }
  else if (act === 'revise') {
    const ins = ($('#revText').value || '').trim(); if (!ins) { toast('어떻게 고칠지 적어 주세요'); return; }
    revCtl = new AbortController(); S.revBusy = true; renderResult();
    try {
      const sayR = (m) => { const t = $('#revBusyText'); if (t) t.textContent = m; };
      const bref = sc.genre === 'beauty' ? beautyRefs().find((r) => r.id === (sc.input && sc.input.refId)) : null;
      const text = await askBest(sc.genre === 'beauty' ? buildBeautyRevisePrompt(sc, ins, bref ? beautyRefPack(bref) : null) : buildRevisePrompt(sc, ins),
        { signal: revCtl.signal, kind: '다듬기', say: sayR, onLen: (n) => sayR(`고치는 중… ${n}자`) });
      const nsc = versionsFrom(text, sc.input || {})[0];
      if (sc.genre === 'beauty') { beautyDecorate([nsc], sc.input || {}); if (sc.source) nsc.source = sc.source; }
      nsc.label = '다듬은 버전'; nsc.ideaIds = sc.ideaIds || []; nsc.savedId = sc.savedId; nsc.createdAt = sc.createdAt;
      const alts = (S.alts && S.alts.includes(sc) ? S.alts : [sc]).concat([nsc]);
      LS.set('sw.rev', ''); S.revBusy = false; revCtl = null; setCurrent(nsc, alts); toast('다듬었어요. 위 버튼으로 전 버전과 비교할 수 있어요'); return;
    } catch (err) { if (!isAbort(err)) toast(errMsg(err)); }
    S.revBusy = false; revCtl = null; renderResult();
  }
}

// ── 1.17.0 내 대본 검토 (사용자 11/17 "소원저장소도 이런 식으로 피드백 잘 해 줘") ──
// 사용자가 레퍼를 변형해 직접 쓴 대본을 simli-marketing 기준(구조·후킹 2초·베네핏·딸깍·받는 것 일치·설득 원칙·CTA)과
// 메모리 규칙(괄호 소자막·화면, 저작권, 수익 화면, 표기)으로 짚고, 고친 통합본을 ``` 안에 준다. 고쳐서 다시 넣으면 지난 검토와 비교한다.
const RV_CTA = {
  '인스타 릴스': '인스타 릴스 = 팔로우 + 댓글 키워드 하나(자료에 뭐가 들었는지 살짝 말해 주기).',
  '유튜브 쇼츠': '유튜브 쇼츠 = 댓글 질문 하나(팔로우·키워드 댓글 대신 시청자가 답할 질문).',
  '광고·공구·제휴': '광고·공구·제휴 = 댓글만(팔로우 요구하면 전환이 떨어짐). 광고인 게 문제 해결 전까지 드러나지 않게.',
  '유튜브 롱폼': '유튜브 롱폼 = 댓글 질문 하나. 롱폼은 3~4분, 기릿처럼 풀어서 설명.',
};
function buildReviewPrompt(script, ch, prev) {
  return `너는 "신혼테크"(2030 초보 대상 돈·재테크·AI 부업 정보 채널)의 숏폼 대본을 검토하는 편집자야. 사용자가 터진 레퍼런스를 변형해서 직접 쓴 대본을 심리 구조 기준으로 검토하고, 고친 통합본을 줘.

[올릴 곳] ${ch}

[검토 기준 — 해당하는 것만 짚어]
1. 구조: 대본에 적힌 구조(없으면 칸 이름으로 짐작)의 뼈대 순서를 따르는지.
   - 혜택강조형: 후킹(충격 혜택) → 주제 → 혜택 나열 → FOMO → CTA. "0원·공짜·무료"면 셈.
   - 문제해결형: 후킹 → 주제·베네핏 → 공감·문제 → 해결(딸깍) → CTA.
   - N가지형: 후킹 → 베네핏+주제+N가지 → 하나씩 짧게 → CTA(상세는 자료로).
   - 인터뷰형·질문형: 질문(후킹) → 답(베네핏) → 문제 → 정보 → CTA.
2. 후킹: 첫 문장만 듣고 2초 안에 "나한테 해당되나, 뭘 얻나/잃나"가 답이 되는지. 시청자 이득(무료·금액·시간)이 문장 앞에 있는지, 괄호·소자막·문장 뒤에 숨어 있지 않은지. 대상(예: 블로그 하는 분들, 2030)이 보이는지. "제가 만들었어요"처럼 내 얘기로 시작하면 이득을 앞으로 꺼내라고 짚기.
3. 베네핏: 내가 얼마나 애썼는지 말고 시청자가 얻을 변화인지. 추상어(폼 미쳤다, 삶의 질, 현명하게, 효율 2배)는 숫자로 바꾸는 예시를 줘. 숫자는 1·3·5·7·10처럼 쉬운 것.
4. 해결은 딸깍: "세팅부터 해 놓는 게 핵심", "이 상태에서", "여기에 ○○ 넣으면"처럼 조건이 쌓이거나 할 일이 많아 보이면 짚고, "○○ 넣으면 → ○○ 나옴" 한 동작으로 줄인 예시를 줘. 거짓말은 안 됨(사실 안에서 유리한 것만).
5. 공감: 시청자를 탓하지 않는지(물가·나라·경제가 공동의 적). 이득 80 : 손실 20, 손실을 꺼냈으면 해결로 닫는지. 손실회피("안 쓰면 나만 손해")가 FOMO 자리에 있으면 좋다고 짚기.
6. 길이: 혜택·항목이 4개 넘으면 30초를 넘기기 쉬우니 3개 안팎으로 줄이거나 화면으로 빠르게 넘기라고.
7. 받는 것 일치: 후킹에서 약속한 것(프로그램·가이드·자료·템플릿)과 CTA 앞에서 준다고 한 것이 같은지. 다르면 댓글 단 사람이 실망한다고 짚기. 목적어 없이 "정리해 놨으니까"만 있으면 뭘 정리했는지 넣으라고.
8. 빈 칸: "혜택 강조)"처럼 칸 이름만 있고 비어 있는 칸은 무엇을 넣을지 예시 문장으로.
9. 설득 7원칙(사회적 증거·상호성·일관성·호감·희소성·권위·연대감) 중 들어간 것을 세고, 2개 미만이면 짚기. 희소성(기한·인원)은 실제로 있을 때만 쓰고 지어내지 말라고.
10. CTA: ${RV_CTA[ch] || RV_CTA['인스타 릴스']} 댓글 키워드는 주제 단어("월천 달아줘" 같은 공격형, '무료' 반복은 스팸 위험).
11. 메인 키워드(레퍼에서 터진 행동·사물·이득 단어, 예: 블로그 자동화, 체크카드)는 바꾸라고 하지 마. 숫자·대상·꾸밈말만 손봐.
12. 괄호 ( ) 안은 소자막·화면 요소야. 괄호마다 봐:
   - 소자막으로 숨기기엔 아까운 큰 이득(무료 등)이면 메인 자막이나 말로 꺼내라고.
   - 화면에서 보면 뜻이 모호한 말(예: "(선택)")은 바로 읽히는 말로("(안 적어도 돼요)").
   - 남의 뉴스 기사·뉴스 썸네일·남의 유튜브 썸네일 캡처는 저작권 때문에 금지 → 미리캔버스 이모지·아이콘, 내 화면 녹화로.
   - 수익·금액 화면은 실제 정산 화면만, 계좌번호 같은 개인정보는 가리고, 소자막으로 숫자를 부풀리지 않기.
   - 주식 차트 이모지 금지, 사람 사진은 사용자 본인 얼굴만.
   - "(자동으로 써지는 모습 영상)"처럼 증거를 보여 주는 화면은 좋다고 짚기.
13. 금융·수익 문구: "누구나 수익", "자동 수익 보장"처럼 들리면 과장 신고 위험이라고.
14. 표기: 맞춤법·띄어쓰기(셋팅→세팅, 하는게→하는 게, 안쓰면→안 쓰면, 한번에→한 번에, 싸주는데처럼 오타), 요체 대본 안에서 혼자 튀는 ~입니다, ".?" ".!" 같은 문장부호.
${prev ? `
[지난 검토 — 이어서 비교]
사용자가 지난 검토를 보고 대본을 고쳐서 다시 넣었어. 먼저 무엇이 바뀌었는지 알아채고(뺀 것·더한 것·옮긴 것), 좋아진 점을 첫 문단에서 짚어. 지난번에 짚었는데 그대로인 건 짧게 한 번만 다시 말하고, 같은 설명을 길게 반복하지 마. 이번에 새로 생긴 문제(오타 포함)도 짚어.

지난번 대본:
${String(prev.script).slice(0, 4000)}

지난번 검토:
${String(prev.text).slice(0, 6000)}
` : ''}
[답 형식 — 이대로]
- 한국어 요체로, 옆에서 말해 주듯 이어서 써. 이유·결과는 "~는데", "~해서", "~니까"로 한 문장 안에 이어. 같은 끝맺음(~어요)이 세 번 이어지지 않게 ~거든요·~는데요·~습니다를 섞어.
- 쓰지 않는 것: ** 굵게, # 머리말 기호, 이모지, "정리하면·결론은·핵심은·한마디로", "A가 아니라 B예요" 뒤집기, "세 가지예요. 첫째" 개수 예고, 혼자 묻고 답하기, 감성 마무리, "무려·압도적" 같은 꾸밈말.
- 맨 앞 문단 두세 문장: 구조가 맞는지 전체 판단과 가장 큰 문제 하나.
- "잘 된 부분" 한 줄 뒤에 "- " 목록 2~4개(무엇이 어떤 심리로 먹히는지).
- "고치면 좋은 부분" 한 줄 뒤에 "- " 목록. 효과 큰 것부터, 항목마다 문제 + 이유 + 바꾼 예시 문장.
- "소자막·화면" 한 줄 뒤에 "- " 목록. 괄호마다 짧게, 문제 없는 것들은 한 항목으로 묶어.
- "표기" 한 줄 뒤에 한 문단.
- 그다음 "고친 통합본" 한 줄, 그리고 \`\`\` 로 감싼 통합본. 사용자 말투·칸 이름·"/" 줄 나눔·괄호 형식을 그대로 두고 걸리는 데만 고쳐. 비어 있던 칸은 채워.
- 통합본 뒤에 한두 문장: 네가 예시로 지어 넣은 숫자·내용(예: 걸리는 시간, 자료에 든 것)을 짚고 실제 것으로 바꾸라고. 확인 못 한 사실을 사실처럼 쓰지 마.

[검토할 대본]
${script}`;
}
const RV = { busy: false, ctl: null };
function renderReview() {
  const out = $('#rvOut'); if (!out) return;
  const r = LS.get('sw.review', null);
  $('#rvBtn').disabled = RV.busy;
  $('#rvBtn').innerHTML = `검토 받기 <span class="tier">${claudeKey() ? 'Fable 5.1' : 'Fable · 맥북'}</span>`;
  $('#rvBusy').hidden = !RV.busy;
  if (!r || !r.text) { out.hidden = true; out.innerHTML = ''; return; }
  out.hidden = false;
  const parts = String(r.text).split(/```[^\n]*\n?([\s\S]*?)```/);   // 홀수 칸 = 통합본
  const full = parts.filter((_, i) => i % 2 === 1).map((s) => s.trim()).filter(Boolean);
  out.innerHTML = `<p class="rv-meta">${esc(fmtDate(r.at))} 검토${r.round > 1 ? ` · ${r.round}번째` : ''}${r.ch ? ` · ${esc(r.ch)}` : ''}</p>`
    + parts.map((s, i) => (i % 2 ? `<pre class="rv-full">${esc(s.trim())}</pre>` : s.trim() ? `<div class="rv-text">${esc(s.trim())}</div>` : '')).join('')
    + `<div class="sc-btns"><button class="aqua-btn small" type="button" data-rv="copyAll">검토 복사</button>${full.length ? '<button class="ghost-btn" type="button" data-rv="copyFull">통합본 복사</button><button class="ghost-btn" type="button" data-rv="useFull">통합본으로 다시 검토</button>' : ''}<button class="ghost-btn" type="button" data-rv="clear">지우기</button></div>`;
}
async function runReview(resume) {
  const script = ($('#rvText').value || '').trim();
  if (!resume && script.length < 20) { toast('검토할 대본을 붙여 넣어 주세요'); return; }
  if (!resume && !claudeKey() && !SW.cfg().token) { toast('설정 ①에 GitHub 열쇠가 있어야 맥북에 보낼 수 있어요'); return; }
  const ch = resume ? (resume.ch || '인스타 릴스') : $('#rvCh').value;
  const last = LS.get('sw.review', null);
  const prev = !resume && $('#rvPrev').value === '1' && last && last.text && last.script && last.script.trim() !== script ? last : null;
  RV.busy = true; RV.ctl = new AbortController(); renderReview();
  const say = (m) => { const t = $('#rvBusyText'); if (t) t.textContent = m; };
  say(claudeKey() ? 'Fable이 대본을 읽는 중… 1~2분' : resume ? '맥북에 보낸 검토를 이어서 기다리는 중…' : '맥북에 보내는 중…');
  let keep = false;
  try {
    const text = await askBest(resume ? null : buildReviewPrompt(script, ch, prev), { signal: RV.ctl.signal, kind: '검토', say, resume,
      onLen: (n) => say(`검토 쓰는 중… ${n}자`),
      onSent: (req) => LS.set('sw.macRev', { ...req, script, ch, round: prev ? (prev.round || 1) + 1 : 1, at: Date.now() }) });
    const src = resume || { script, ch, round: prev ? (prev.round || 1) + 1 : 1 };
    LS.set('sw.review', { script: src.script, ch: src.ch, round: src.round, text: String(text).trim(), at: localISO() });
    toast('검토가 왔어요'); setTimeout(() => { const o = $('#rvOut'); if (o && !o.hidden) o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
  } catch (e) {
    keep = !!(e && e.keep);
    if (resume && e && e.gone) { /* 이미 없어진 요청 */ }
    else if (!isAbort(e)) toast(errMsg(e));
  } finally {
    RV.busy = false; RV.ctl = null; if (!keep) LS.set('sw.macRev', null); renderReview();
  }
}
function onReviewClick(e) {
  const b = e.target.closest('[data-rv]'); if (!b) return;
  const r = LS.get('sw.review', null); if (!r) return;
  const full = String(r.text).split(/```[^\n]*\n?([\s\S]*?)```/).filter((_, i) => i % 2 === 1).map((s) => s.trim()).filter(Boolean);
  const act = b.dataset.rv;
  if (act === 'copyAll') copyText(String(r.text).replace(/```[^\n]*\n?/g, ''), '검토');
  else if (act === 'copyFull' && full.length) copyText(full[full.length - 1], '통합본');
  else if (act === 'useFull' && full.length) { $('#rvText').value = full[full.length - 1]; LS.set('sw.rvText', $('#rvText').value); $('#rvText').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('통합본을 칸에 넣었어요. 더 고치고 검토 받기를 눌러요'); }
  else if (act === 'clear') { LS.set('sw.review', null); renderReview(); }
}

function saveCurrent() {
  const sc = S.current; if (!sc || sc.example) return;
  const now = new Date();
  const old = sc.savedId ? allScripts().find((x) => x.id === sc.savedId) : null;
  const entry = {
    id: sc.savedId || SW.makeId(now), title: sc.title, cover: sc.cover, structure: sc.structure, hookType: sc.hookType, why: sc.why,
    slots: sc.slots, ctaKeyword: sc.ctaKeyword, caption: sc.caption, hashtags: sc.hashtags, needCheck: sc.needCheck,
    topic: sc.topic, input: sc.input || {}, ideaIds: sc.ideaIds || [],
    ...(sc.genre === 'beauty' ? { genre: 'beauty', source: sc.source || null } : {}),   // 1.12.0: 뷰티(영어)는 표절검사 없이 저장
    status: old ? old.status : '초안', createdAt: old ? old.createdAt : (sc.createdAt || localISO(now)), updatedAt: localISO(now),
  };
  sPut(entry);
  sc.savedId = entry.id; sc.createdAt = entry.createdAt; persistCur();
  const used = new Set(sc.usedIdeaIds && sc.usedIdeaIds.length ? sc.usedIdeaIds : (sc.ideaIds || []));
  used.forEach((id) => { SW.markUsed(id, sc.title); S.attached.delete(id); });
  LS.set('sw.attached', [...S.attached]); renderAttach();
  toast(old ? '완성대본을 새 버전으로 바꿨어요 ★' : '완성대본목록에 저장했어요 ★');
}

// ── 붙여넣기(열쇠 없이 Claude 앱으로 뽑은 답) ─────────────
function applyPasted() {
  const raw = $('#pasteBox').value.trim(); if (!raw) { toast('Claude 답을 붙여 넣어 주세요'); return; }
  try {
    const beauty = S.genre === 'beauty';
    const inp = beauty ? readBeautyForm() : readForm();
    const vs = versionsFrom(raw, inp);
    if (beauty) beautyDecorate(vs, inp);
    const ids = ideas().filter((x) => S.attached.has(x.id)).map((x) => x.id); vs.forEach((v) => { v.ideaIds = ids; });
    $('#pasteBox').value = ''; setCurrent(vs[0], vs); toast('붙여 넣은 대본을 열었어요');
    $('#resultWin').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch { toast('대본 형식을 못 읽었어요. Claude 답 전체를 그대로 붙여 넣어 주세요'); }
}

// ── 복사 ─────────────────────────────────────────────────
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast(`${label || ''} 복사했어요`); }
  catch { $('#copyArea').value = text; $('#copySheet').showModal(); $('#copyArea').select(); }
}

// ── 완성대본목록 ─────────────────────────────────────────
function hookOf(x) { return x.slots && x.slots[0] ? x.slots[0].lines.map((l) => l.text).join(' ') : ''; }
// 1.12.0: 완성대본(경제) / 완성대본(뷰티) 두 탭 — genre 'beauty' 만 뷰티, 없거나 다른 값은 경제(옛 대본 전부)
const isBeauty = (x) => x && x.genre === 'beauty';
const SC_TABS = [
  { beauty: false, count: '#scriptCount', filter: '#scFilter', list: '#scList', f: 'scFilter', q: 'scQ', empty: '아직 완성 대본이 없어요. 대본 탭에서 뽑고 ★ 저장을 누르면 여기 쌓여요' },
  { beauty: true, count: '#beautyCount', filter: '#bcFilter', list: '#bcList', f: 'bcFilter', q: 'bcQ', empty: '아직 뷰티 대본이 없어요. 만들기에서 뷰티를 고르고 영어 대본을 뽑아 ★ 저장하면 여기 쌓여요' },
];
// ── 완성대본 카드에서 바로 수정 요청 (1.18.0) ────────────────
// 카드의 요청 칸에 적고 보내면 Fable(열쇠 없으면 맥북 Claude)이 그 대본을 요청대로 고쳐 그 자리에 덮어쓴다. 고치기 전 것은 x.prev 에 한 번 남는다.
// 맥북에 보낸 요청은 sw.macFix 에 남겨 앱을 닫았다 열어도 이어받는다.
const FIX = { job: null, msg: '', ctl: null, drafts: LS.get('sw.fixDrafts', {}) };
function fixSay(m) { FIX.msg = m; document.querySelectorAll('[data-fixmsg]').forEach((p) => { p.textContent = m; }); }
async function runFix(x, request, resume) {
  if (FIX.job && !resume) { toast('앞 수정 요청이 끝난 뒤에 보낼 수 있어요'); return; }
  if (!claudeKey() && !SW.cfg().token) { toast('설정 ①에 GitHub 열쇠가 있어야 맥북에 보낼 수 있어요'); return; }
  FIX.job = { scriptId: x.id, request }; FIX.msg = resume ? '맥북에 보낸 수정 요청을 이어서 기다리는 중…' : '맥북에 보내는 중…'; FIX.ctl = new AbortController(); renderScripts();
  let keep = false;
  try {
    const bref = isBeauty(x) ? beautyRefs().find((r) => r.id === (x.input && x.input.refId)) : null;
    const prompt = resume ? '' : (isBeauty(x) ? buildBeautyRevisePrompt(x, request, bref ? beautyRefPack(bref) : null) : buildRevisePrompt(x, request));
    const text = await askBest(prompt, { signal: FIX.ctl.signal, kind: '다듬기', resume, say: fixSay, onLen: (n) => fixSay(`고치는 중… ${n}자`),
      onSent: (req) => LS.set('sw.macFix', { ...req, scriptId: x.id, request, at: Date.now() }) });
    const cur = allScripts().find((s) => s.id === x.id) || x;
    const v = versionsFrom(text, cur.input || {})[0];
    if (isBeauty(cur)) beautyDecorate([v], cur.input || {});
    const base = { ...cur }; delete base._wait; delete base.prev;
    const now = localISO();
    sPut({ ...base, title: v.title || cur.title, cover: v.cover && v.cover.length ? v.cover : cur.cover, structure: v.structure || cur.structure, hookType: v.hookType || cur.hookType,
      slots: v.slots, ctaKeyword: v.ctaKeyword || cur.ctaKeyword, caption: v.caption || cur.caption, hashtags: v.hashtags && v.hashtags.length ? v.hashtags : cur.hashtags, needCheck: v.needCheck || [],
      updatedAt: now, fixes: (cur.fixes || []).concat([{ at: now, request }]).slice(-20),
      prev: { title: cur.title, cover: cur.cover, slots: cur.slots, caption: cur.caption, hashtags: cur.hashtags, needCheck: cur.needCheck, ctaKeyword: cur.ctaKeyword, at: cur.updatedAt || cur.createdAt } });
    delete FIX.drafts[x.id]; LS.set('sw.fixDrafts', FIX.drafts);
    toast('요청대로 고쳤어요. 마음에 안 들면 ↩ 고치기 전으로');
  } catch (e) {
    keep = !!(e && e.keep);
    if (resume && e && e.gone) { /* 이어받을 요청이 이미 없어졌으면 조용히 */ }
    else if (!isAbort(e)) toast(errMsg(e));
  } finally { FIX.job = null; FIX.ctl = null; FIX.msg = ''; if (!keep) LS.set('sw.macFix', null); renderScripts(); }
}
function onCardClick(e) {
  const tg = e.target.closest('[data-act="toggleAll"]');
  if (tg) { S.scOpenAll = !S.scOpenAll; LS.set('sw.scOpenAll', S.scOpenAll); renderScripts(); return; }
  const c = e.target.closest('[data-id]'); if (!c) return;
  const x = allScripts().find((s) => s.id === c.dataset.id); if (!x) return;
  const b = e.target.closest('[data-act]');
  if (!b) {
    if (e.target.closest('[data-open]') || (!S.scOpenAll && !e.target.closest('.sc-fix, .sc-busy'))) { S.openId = x.id; S.sheetEditing = false; S.sheetConfirm = false; renderSheet(); }
    return;
  }
  const act = b.dataset.act;
  if (act === 'fixSend') {
    const ta = c.querySelector('textarea[data-fix]'); const req = (ta && ta.value || '').trim();
    if (!req) { toast('어떻게 고칠지 적어 주세요'); if (ta) ta.focus(); return; }
    runFix(x, req);
  } else if (act === 'fixStop') { if (FIX.ctl) FIX.ctl.abort(); }
  else if (act === 'cardEdit') { S.openId = x.id; S.sheetEditing = true; S.sheetConfirm = false; renderSheet(); }
  else if (act === 'cardCopy') copyText(scriptText(x), '대본');
  else if (act === 'fixUndo' && x.prev) {
    const base = { ...x }; delete base._wait; delete base.prev;
    sPut({ ...base, title: x.prev.title, cover: x.prev.cover, slots: x.prev.slots, caption: x.prev.caption, hashtags: x.prev.hashtags, needCheck: x.prev.needCheck, ctaKeyword: x.prev.ctaKeyword, updatedAt: localISO() });
    toast('고치기 전 대본으로 돌렸어요');
  }
}
function onCardInput(e) { const ta = e.target.closest('textarea[data-fix]'); if (!ta) return; const c = ta.closest('[data-id]'); if (!c) return; if (ta.value.trim()) FIX.drafts[c.dataset.id] = ta.value; else delete FIX.drafts[c.dataset.id]; LS.set('sw.fixDrafts', FIX.drafts); }
function renderScripts() {
  const ae = document.activeElement, keep = ae && ae.matches && ae.matches('textarea[data-fix]') ? { id: ae.id, a: ae.selectionStart, b: ae.selectionEnd } : null;   // 요청을 적는 중에 목록이 다시 그려져도 커서를 지킨다
  renderScriptsInner();
  if (keep) { const t = document.getElementById(keep.id); if (t) { t.focus(); try { t.setSelectionRange(keep.a, keep.b); } catch { /* 무시 */ } } }
}
function renderScriptsInner() {
  const every = allScripts();
  const todo = every.filter((x) => x.auto && (x.status || '초안') === '초안').length;   // 1.8.0 맥북이 매일 뽑은 대본 중 아직 안 찍은 것
  const nb = $('#scriptNavCount'); if (nb) nb.textContent = todo ? String(todo) : '';
  SC_TABS.forEach((t) => {
    const all = every.filter((x) => isBeauty(x) === t.beauty);
    const cnt = $(t.count); if (cnt) cnt.textContent = all.length ? String(all.length) : '';
    const fbox = $(t.filter), box = $(t.list); if (!fbox || !box) return;
    fbox.innerHTML = ['전체'].concat(STATUSES).map((k) => {
      const n = k === '전체' ? all.length : all.filter((x) => (x.status || '초안') === k).length;
      return `<button class="chip${k === S[t.f] ? ' is-on' : ''}" type="button" data-f="${k}" aria-pressed="${k === S[t.f]}">${k} ${n}</button>`;
    }).join('');
    let list = all;
    if (S[t.f] !== '전체') list = list.filter((x) => (x.status || '초안') === S[t.f]);
    if (S[t.q]) { const q = t.beauty ? S[t.q].toLowerCase() : S[t.q]; list = list.filter((x) => { const h = [x.title, x.topic, hookOf(x), (x.cover || []).join(' ')].join(' '); return (t.beauty ? h.toLowerCase() : h).includes(q); }); }
    if (!list.length) {
      box.innerHTML = `<div class="empty"><b>${t.beauty ? '💄' : '📼'}</b>${all.length ? '조건에 맞는 대본이 없어요' : t.empty}</div>`;
    } else {
      // 1.18.0 (12/16 사용자 "완성대본 탭에서 주르륵 확인, 그 페이지에서 직접 수정·수정 요청 바로"): 카드에 대본 전체를 펼쳐 두고, 카드마다 수정 요청 칸·직접 고치기
      box.innerHTML = `<div class="sc-viewbar"><button class="chip${S.scOpenAll ? ' is-on' : ''}" type="button" data-act="toggleAll" aria-pressed="${S.scOpenAll}">${S.scOpenAll ? '📜 대본 펼쳐 보는 중' : '📜 대본 펼쳐 보기'}</button><span class="hint small">${S.scOpenAll ? '누르면 첫 줄만 보여요' : '누르면 카드마다 대본 전체가 보여요'}</span></div>` + list.map((x) => {
        const st = x.status || '초안';
        const said = (x.slots || []).map((sl) => sl.lines.map((l) => l.text).join(' ')).join(' ');
        const len = t.beauty ? `${enWords(said)}단어` : `${said.length}자`;
        const fixing = FIX.job && FIX.job.scriptId === x.id;
        const src = x.auto && x.source ? (x.source.kind === '레퍼런스' ? `${x.source.via === '레이더 대본제작' ? '🎬 레이더' : '🔗 레퍼'} ${x.source.refCode || ''}` : '📰 오늘 이슈') : '';
        const full = S.scOpenAll ? `<div class="sc-full"${t.beauty ? ' lang="en"' : ''}>${(x.slots || []).map((sl) => `<div class="sl"><em>${esc(sl.slot)}</em>${sl.lines.map((l) => `<p>${esc(l.text)}${l.visual ? `<small>( ${esc(l.visual)} )</small>` : ''}</p>`).join('')}</div>`).join('')}</div>` : '';
        const fixBox = fixing
          ? `<div class="sc-busy in-card"><div class="pbar"><i></i></div><p data-fixmsg>${esc(FIX.msg || '맥북에 보내는 중…')}</p><p class="hint small">요청: ${esc(FIX.job.request)}</p><button class="ghost-btn" type="button" data-act="fixStop">그만</button></div>`
          : `<div class="sc-fix"><label class="sr-only" for="fx-${esc(x.id)}">수정 요청</label><textarea id="fx-${esc(x.id)}" class="paper" data-fix rows="2" placeholder="수정 요청 — 예: 후킹 더 세게, 해결 칸에 숫자 하나만">${esc(FIX.drafts[x.id] || '')}</textarea>
            <div class="sc-btns"><button class="aqua-btn small" type="button" data-act="fixSend"${FIX.job ? ' disabled' : ''}>✏️ 수정 요청</button><button class="ghost-btn" type="button" data-act="cardEdit">직접 고치기</button><button class="ghost-btn" type="button" data-act="cardCopy">복사</button>${x.prev ? '<button class="ghost-btn" type="button" data-act="fixUndo">↩ 고치기 전으로</button>' : ''}</div></div>`;
        return `<div class="sc-card" data-id="${esc(x.id)}">
        <button class="sc-open" type="button" data-open>
        <span class="bar"><span>${fmtDate(x.createdAt)} · ${esc(x.structure || '')}</span><span class="st st-${esc(st)}">${esc(st)}</span></span>
        <span class="in"><span class="hk"${t.beauty ? ' lang="en"' : ''}>${esc(hookOf(x))}</span><span class="ti">${esc(x.title)}</span>
        <span class="chips">${x.auto ? '<span class="tag auto">🤖 자동</span>' : ''}${src ? `<span class="tag">${esc(src)}</span>` : ''}${t.beauty && x.source && x.source.code ? `<span class="tag">레퍼 ${esc(x.source.code)}</span>` : ''}<span class="tag used">${esc(x.hookType || '후킹')}</span><span class="tag">${len}</span>${x.ctaKeyword ? `<span class="tag">'${esc(x.ctaKeyword)}'</span>` : ''}${x.fixes && x.fixes.length ? `<span class="tag">✏️ 수정 ${x.fixes.length}</span>` : ''}${x._wait ? '<span class="tag wait">⏳ 올리는 중</span>' : ''}</span></span>
        </button>${full}${fixBox}
      </div>`;
      }).join('');
    }
  });
  if (S.openId && $('#scriptSheet').open) renderSheet();   // 닫힌 직후(close 이벤트 전) 올리기가 끝나도 시트가 되살아나지 않게
}
// 뷰티 대본: 어느 영어 레퍼에서 왔는지
function beautySourceHtml(x) {
  const s = x.source; if (!isBeauty(x) || !s || !(s.code || s.url)) return '';
  return `<div class="sc-box sc-src"><b>💄 레퍼런스</b><div>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.code || '영상 열기')} ↗</a>` : esc(s.code)}</div></div>`;
}
function renderSheet() {
  const x = allScripts().find((s) => s.id === S.openId);
  const dlg = $('#scriptSheet');
  if (!x) { if (dlg.open) dlg.close(); S.openId = null; return; }
  const st = x.status || '초안';
  $('#sheetTitle').textContent = `★ ${x.title}`;
  $('#sheetBody').innerHTML = `
    ${headHtml(x, `${x.createdAt.slice(0, 10)} 저장${x.updatedAt && x.updatedAt !== x.createdAt ? ` · ${x.updatedAt.slice(0, 10)} 고침` : ''}`)}
    <div class="chips" role="group" aria-label="상태">${STATUSES.map((k) => `<button class="chip${k === st ? ' is-on' : ''}" type="button" data-st="${k}" aria-pressed="${k === st}">${k}</button>`).join('')}</div>
    ${checksHtml(x)}
    ${sourceHtml(x)}${beautySourceHtml(x)}
    ${isBeauty(x) ? '' : expandHtml(x)}
    ${slotsHtml(x, S.sheetEditing, false)}
    ${extrasHtml(x)}
    <div class="sc-btns">
      ${S.sheetEditing ? '<button class="aqua-btn small" type="button" data-act="sEditDone">고친 거 저장</button><button class="ghost-btn" type="button" data-act="sEditCancel">취소</button>'
        : '<button class="aqua-btn small" type="button" data-act="sCopy">대본 복사</button><button class="ghost-btn" type="button" data-act="sSay">자막만</button><button class="ghost-btn" type="button" data-act="sCap">캡션</button><button class="ghost-btn" type="button" data-act="sEdit">고치기</button><button class="ghost-btn" type="button" data-act="sRework">다시 다듬기</button>'}
    </div>
    <div class="sc-btns">${S.sheetConfirm ? '<button class="danger-btn" type="button" data-act="sReallyDel">정말 지우기</button><button class="ghost-btn" type="button" data-act="sCancelDel">남겨 두기</button>' : '<button class="ghost-btn" type="button" data-act="sDel">이 대본 지우기</button>'}</div>`;
  if (!dlg.open) dlg.showModal();
}
function onSheetClick(e) {
  const x = allScripts().find((s) => s.id === S.openId); if (!x) return;
  const st = e.target.closest('[data-st]');
  if (st) { sPut({ ...x, _wait: undefined, status: st.dataset.st, updatedAt: localISO() }); toast(`${st.dataset.st}(으)로 바꿨어요`); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  const clean = (o) => { const c = { ...o }; delete c._wait; return c; };
  if (act === 'expand') { expandScript(x); return; }
  if (act === 'expandStop') { if (expandCtl) expandCtl.abort(); return; }
  if (act === 'copyEbook' && x.expand) { copyText(x.expand.ebookMd, '전자책'); return; }
  if (act === 'copyBlog' && x.expand) { copyText(`${x.expand.blogTitle}\n\n${x.expand.blogBody}`, '블로그 글'); return; }
  if (act === 'sCopy') copyText(scriptText(x), '대본');
  else if (act === 'sSay') copyText(scriptText(x, 'say'), '자막');
  else if (act === 'sCap') copyText(scriptText(x, 'caption'), '캡션');
  else if (act === 'sEdit') { S.sheetEditing = true; renderSheet(); }
  else if (act === 'sEditCancel') { S.sheetEditing = false; renderSheet(); }
  else if (act === 'sEditDone') {
    const slots = JSON.parse(JSON.stringify(x.slots));
    $('#sheetBody').querySelectorAll('textarea[data-si]').forEach((t) => { slots[+t.dataset.si].lines[+t.dataset.li][t.dataset.f] = t.value.trim(); });
    slots.forEach((s) => { s.lines = s.lines.filter((l) => l.text); });
    S.sheetEditing = false; sPut({ ...clean(x), slots: slots.filter((s) => s.lines.length), updatedAt: localISO() }); toast('저장했어요');
  }
  else if (act === 'sRework') {
    const c = clean(JSON.parse(JSON.stringify(x)));
    setGenre(isBeauty(x) ? 'beauty' : 'econ');
    setCurrent({ ...c, savedId: x.id, usedIdeaIds: [], ideaIds: x.ideaIds || [] }, []);
    $('#scriptSheet').close(); S.openId = null; SW.switchTab('make');
    setTimeout(() => $('#resultWin').scrollIntoView({ block: 'start' }), 60);
    toast('대본 탭으로 옮겼어요. 다듬고 다시 ★ 저장하면 덮어써요');
  }
  else if (act === 'sDel') { S.sheetConfirm = true; renderSheet(); }
  else if (act === 'sCancelDel') { S.sheetConfirm = false; renderSheet(); }
  else if (act === 'sReallyDel') { S.sheetConfirm = false; S.openId = null; $('#scriptSheet').close(); sDel(x); toast('지웠어요'); }
}

// ── 설정 ④ Claude 열쇠 ───────────────────────────────────
async function saveKey() {
  const v = $('#claudeKey').value.trim();
  const msg = (t, c) => { const m = $('#claudeMsg'); m.textContent = t; m.className = 'msg' + (c ? ' ' + c : ''); };
  if (!v) { msg('열쇠를 먼저 붙여넣어 주세요', 'err'); return; }
  const before = claudeKey(); LS.set('mb.claudeKey', v); msg('확인하는 중…', ''); $('#claudeSave').disabled = true;
  try {
    await client().messages.create({ model: M_QUICK, max_tokens: 8, messages: [{ role: 'user', content: '네' }] });
    $('#claudeKey').value = ''; msg('연결됐어요 ✔ 이제 대본 뽑기를 쓸 수 있어요', 'ok');
  } catch (e) { LS.set('mb.claudeKey', before); msg(errMsg(e), 'err'); }
  finally { $('#claudeSave').disabled = false; renderKeyState(); }
}
function forgetKey() { LS.set('mb.claudeKey', ''); renderKeyState(); toast('Claude 열쇠를 지웠어요'); }
function renderKeyState() {
  const has = !!claudeKey();
  $('#claudeKey').placeholder = has ? '열쇠가 들어 있어요 · 바꾸려면 새로 붙여넣기' : 'sk-ant-… 붙여넣기';
  $('#claudeForget').hidden = !has; renderKeyHint();
}

// ── 시작 ─────────────────────────────────────────────────
function init() {
  const f = LS.get('sw.form', {});
  fillSelect('#mStruct', ['자동'].concat(Object.keys(STRUCTS)), f.struct || '자동');
  fillSelect('#mHook', ['자동'].concat(HOOKS.map((h) => h[0])), f.hook || '자동');
  fillSelect('#mTone', Object.keys(TONES), f.tone || '보보스식 요체');
  fillSelect('#mLen', Object.keys(LENS), f.len || Object.keys(LENS)[0]);
  $('#mTopic').value = f.topic || ''; $('#mRough').value = f.rough || ''; $('#mFacts').value = f.facts || ''; $('#mCta').value = f.cta || '';
  ['#mTopic', '#mRough', '#mFacts', '#mCta'].forEach((s) => $(s).addEventListener('input', saveForm));
  $('#mTopic').addEventListener('input', (e) => { if (!e.isTrusted && S.genre !== 'econ') setGenre('econ'); });   // 급상승·촬영대기의 '대본 탭에 넣기'는 경제 대본
  ['#mStruct', '#mHook', '#mTone', '#mLen'].forEach((s) => $(s).addEventListener('change', saveForm));
  $('#attachList').addEventListener('change', (e) => {
    const c = e.target.closest('input[data-id]'); if (!c) return;
    if (c.checked) S.attached.add(c.dataset.id); else S.attached.delete(c.dataset.id);
    LS.set('sw.attached', [...S.attached]);
  });
  $('#genBtn').addEventListener('click', generate);
  $('#genStop').addEventListener('click', () => { if (genCtl) genCtl.abort(); });
  $('#genErr').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'openKey') SW.openSettings();
    if (b.dataset.act === 'copyPrompt') { const pr = currentPrompt(); if (pr) copyText(pr, '프롬프트'); else toast('영어 레퍼런스를 하나 골라 주세요'); }
  });
  $('#copyPromptBtn').addEventListener('click', () => {
    if (S.genre === 'beauty') { if (!beautyRef()) { toast('영어 레퍼런스를 먼저 골라 주세요'); return; } copyText(currentPrompt(), '프롬프트'); return; }
    const inp = readForm(); if (!inp.topic && !inp.rough) { toast('주제나 대강 대본을 먼저 적어 주세요'); return; } copyText(buildPrompt(inp, ideas().filter((x) => S.attached.has(x.id))), '프롬프트');
  });
  // 1.12.0 경제 / 뷰티 고르기 (마지막 선택 기억)
  $('#genrePick').addEventListener('click', (e) => { const b = e.target.closest('[data-genre]'); if (b) setGenre(b.dataset.genre); });
  $('#bRefList').addEventListener('change', (e) => { const r = e.target.closest('input[name=bRef]'); if (!r) return; S.bRef = r.value; LS.set('sw.bRef', S.bRef); renderBeautyRefs(); });
  const bf = LS.get('sw.bform', {}); $('#bTopic').value = bf.topic || ''; $('#bNote').value = bf.note || '';
  ['#bTopic', '#bNote'].forEach((q) => $(q).addEventListener('input', saveBeautyForm));
  $('#bOpenMe').addEventListener('click', () => SW.openSettings());
  // 설정 ⑤ 뷰티 내 정보
  const meBox = $('#beautyMe'); meBox.value = beautyMe();
  $('#beautyMeSave').addEventListener('click', () => { const v = meBox.value.trim(); LS.set('sw.beautyMe', v === BEAUTY_ME_DEFAULT.trim() ? '' : v); meBox.value = beautyMe(); toast('뷰티 내 정보를 저장했어요'); });
  $('#beautyMeReset').addEventListener('click', () => { LS.set('sw.beautyMe', ''); meBox.value = beautyMe(); toast('기본값으로 돌렸어요'); });
  $('#pasteApply').addEventListener('click', applyPasted);
  // 1.17.0 내 대본 검토
  $('#rvText').value = LS.get('sw.rvText', '');
  $('#rvText').addEventListener('input', (e) => LS.set('sw.rvText', e.target.value));
  $('#rvCh').value = LS.get('sw.rvCh', '인스타 릴스');
  $('#rvCh').addEventListener('change', (e) => LS.set('sw.rvCh', e.target.value));
  $('#rvBtn').addEventListener('click', () => runReview());
  $('#rvStop').addEventListener('click', () => { if (RV.ctl) RV.ctl.abort(); });
  $('#rvOut').addEventListener('click', onReviewClick);
  renderReview();
  const rvPend = LS.get('sw.macRev', null);   // 맥북에 보낸 검토도 앱을 닫았다 열면 이어서 기다린다 (40분까지)
  if (rvPend && rvPend.id && !claudeKey() && Date.now() - (rvPend.at || 0) < 40 * 60 * 1000) runReview(rvPend);
  else if (rvPend) LS.set('sw.macRev', null);
  $('#resultBody').addEventListener('click', onResultClick);
  $('#scFilter').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; S.scFilter = b.dataset.f; renderScripts(); });
  $('#scQ').addEventListener('input', (e) => { S.scQ = e.target.value.trim(); renderScripts(); });
  ['#scList', '#bcList'].forEach((id) => { $(id).addEventListener('click', onCardClick); $(id).addEventListener('input', onCardInput); });
  const fxPend = LS.get('sw.macFix', null);   // 맥북에 보낸 수정 요청도 앱을 닫았다 열면 이어서 기다린다 (40분까지)
  if (fxPend && fxPend.id && fxPend.scriptId && !claudeKey() && Date.now() - (fxPend.at || 0) < 40 * 60 * 1000) setTimeout(() => { const x = allScripts().find((v) => v.id === fxPend.scriptId); if (x) runFix(x, fxPend.request || '', fxPend); else LS.set('sw.macFix', null); }, 1500);
  else if (fxPend) LS.set('sw.macFix', null);
  $('#bcFilter').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; S.bcFilter = b.dataset.f; renderScripts(); });
  $('#bcQ').addEventListener('input', (e) => { S.bcQ = e.target.value.trim(); renderScripts(); });
  $('#sheetBody').addEventListener('click', onSheetClick);
  $('#scriptSheet').addEventListener('close', () => { S.openId = null; });
  $('#claudeSave').addEventListener('click', saveKey);
  $('#claudeForget').addEventListener('click', forgetKey);

  document.addEventListener('sowon:entries', renderAttach);
  document.addEventListener('sowon:tab', (e) => { if (e.detail === 'scripts' || e.detail === 'beauty') sRefresh(); if (e.detail === 'make') { renderAttach(); renderBeautyRefs(); } });
  document.addEventListener('sowon:toScript', (e) => {
    const x = e.detail; S.attached.add(x.id); LS.set('sw.attached', [...S.attached]);
    if (!x.ref && !$('#mRough').value.trim()) { $('#mRough').value = x.text; saveForm(); }   // 레퍼런스는 대강 대본 칸을 채우지 않는다
    setGenre('econ'); renderAttach(); openMore(); SW.switchTab('make'); toast(x.ref ? '대본 탭에 레퍼런스를 붙였어요' : '대본 탭에 메모를 붙였어요');
  });
  document.addEventListener('sowon:topic', async (e) => {   // 스택의 "주제 3개" (Haiku)
    const x = e.detail;
    toast(claudeKey() ? 'Haiku가 주제를 뽑는 중…' : '맥북에 주제 뽑기를 보내요. 보통 30초~1분이에요');
    try {
      const res = await askQuick(`재테크 인스타 릴스 채널 "신혼테크"(2030 초보 대상)의 아이디어 메모야. 이 메모로 찍을 수 있는 릴스 주제 3개를 골라. 소구점은 하나씩, 초보 눈높이, 메모에 없는 숫자는 만들지 마.\n후킹 유형은 다음 중에서: ${HOOKS.map((h) => h[0]).join(', ')}.\nJSON 배열만 답해: [{"topic":"주제 한 줄(25자 안팎)","hookType":"후킹 유형"}]\n\n메모:\n${String(x.text).slice(0, 1500)}`, { kind: '주제', say: phaseToast() });
      const list = (Array.isArray(res) ? res : []).slice(0, 3).map((s) => ({ topic: String(s.topic || ''), hookType: String(s.hookType || '') })).filter((s) => s.topic);
      if (!list.length) { toast('주제가 안 나왔어요. 다시 눌러 주세요'); return; }
      $('#topicList').innerHTML = list.map((s, i) => `<button type="button" data-i="${i}"><em>${esc(s.hookType)}</em>${esc(s.topic)}</button>`).join('');
      $('#topicList').onclick = (ev) => {
        const b = ev.target.closest('[data-i]'); if (!b) return; const s = list[+b.dataset.i];
        $('#mTopic').value = s.topic; const hk = HOOKS.find((h) => h[0] === s.hookType); $('#mHook').value = hk ? hk[0] : '자동';
        S.attached.add(x.id); LS.set('sw.attached', [...S.attached]); saveForm(); renderAttach(); openMore();
        $('#topicSheet').close(); setGenre('econ'); SW.switchTab('make'); toast('주제를 옮겼어요');
      };
      $('#topicSheet').showModal();
    } catch (err) { toast(errMsg(err)); }
  });
  // 대본 스택
  $('#refAdd').addEventListener('click', () => { if (rAdd($('#refUrl').value)) $('#refUrl').value = ''; });
  $('#refRetryAll').addEventListener('click', rRetryAll);
  $('#refUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#refAdd').click(); } });
  $('#refPaste').addEventListener('click', async () => { try { const t = await navigator.clipboard.readText(); if (t) { $('#refUrl').value = t.trim(); } } catch { toast('칸을 길게 눌러 붙여넣어 주세요'); } });
  $('#refFilter').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; R.filter = b.dataset.f; renderRefs(); });
  $('#refList').addEventListener('click', (e) => { const c = e.target.closest('[data-id]'); if (!c) return; R.openId = c.dataset.id; R.confirm = false; renderRefSheet(); });
  $('#refSheetBody').addEventListener('click', onRefSheetClick);
  $('#refSheet').addEventListener('close', () => { R.openId = null; });
  document.addEventListener('sowon:refAdd', (e) => { rAdd(e.detail.url, e.detail.memo); });
  document.addEventListener('sowon:tab', (e) => { if (e.detail === 'refs') rRefresh(); });
  window.addEventListener('online', rFlush);
  window.addEventListener('online', sFlush);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sFlush(); });

  renderGenre(); renderKeyState(); renderAttach(); renderResult(); renderScripts(); renderRefs();
  const pend = LS.get('sw.macGen', null);   // 앱을 닫았다 열어도 맥북에 보낸 대본은 이어서 기다린다 (40분까지)
  if (pend && pend.id && !claudeKey() && Date.now() - (pend.at || 0) < 40 * 60 * 1000) { SW.switchTab('make'); runGen(null, pend.inp || {}, pend.ideaIds || [], pend); }
  else if (pend) LS.set('sw.macGen', null);
  if (S.current && !S.current.example) prefetchAll();   // 후보 없는 대본은 켜자마자 조용히 준비(맥북에 보내 둔 게 있으면 이어받기)
  rRefresh();
  sFlush(); sRefresh();
  corpusFromCache(); setTimeout(loadCorpus, 4000);   // 통합 대본 코퍼스는 첫 화면 뒤에 천천히
}
init();
