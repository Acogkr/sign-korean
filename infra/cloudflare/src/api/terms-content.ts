export const termSections = {
  "business": [
    {
      "title": "수집 정보",
      "body": "계정 식별자, 이메일, 닉네임, 가게명·주소·위치 설명·영업시간·웹사이트, 간판 사진, 사진 이용 권한 확인, 심사·홍보 신청 기록을 처리합니다. 결제 기능은 아직 제공하지 않으며 결제 정보를 수집하지 않습니다."
    },
    {
      "title": "이용 목적 및 공개 범위",
      "body": "사업자 확인, 가게 등록·심사, 학습 콘텐츠 및 가게 소개 제공, 홍보 운영, 고객 문의 대응에 사용합니다. 승인된 가게명·주소·소개·사진·메뉴·영업시간·웹사이트는 앱과 가입 없이 볼 수 있는 웹 소개 페이지에 공개됩니다. 이메일과 로그인 정보는 공개하지 않습니다."
    },
    {
      "title": "사진과 광고 운영",
      "body": "사진에 대한 적법한 이용 권한이 있어야 합니다. 얼굴·차량번호·연락처 등 불필요한 개인정보를 제거해 주세요. 허위·불법 콘텐츠는 거절 또는 중단될 수 있습니다. 유료 노출에는 광고 표시를 하며 학습자의 복습 순서를 바꾸지 않습니다. 노출·방문·매출을 보장하지 않습니다."
    },
    {
      "title": "성과 집계",
      "body": "통계 제공에 동의한 학습자의 가게 노출·상세 열람·메뉴 확인·저장·지도 및 웹사이트 열기를 집계합니다. 중복을 구분하기 위해 가명 계정 식별자, 학습 회차, 화면 종류와 2초 이상 표시 여부를 처리합니다. 사업자에게 개인별 학습 기록이나 학습자의 이메일을 제공하지 않습니다. 집계 수치는 실제 방문이나 매출을 뜻하지 않습니다."
    },
    {
      "title": "보관 및 삭제",
      "body": "계정과 가게 데이터는 탈퇴 시 삭제합니다. 원본 분석 이벤트와 보안 감사 기록은 최대 90일, 요청 기록은 최대 30일 보관 후 삭제합니다. 법령상 별도 보관이 필요한 데이터는 그 근거와 기간을 별도로 고지합니다. 현재 유료 결제는 비활성화되어 있습니다."
    },
    {
      "title": "동의 및 문의",
      "body": "필수 사업자 약관에 동의하지 않으면 사업자 등록·홍보 관리 기능을 사용할 수 없습니다. 수정·삭제·동의 철회는 설정 또는 owner@example.invalid으로 요청할 수 있습니다. 운영자 법적 명칭·주소, 국외 처리 및 위탁업체 정보는 실제 배포 전 확정·고지해야 합니다. 이 문서는 개발용이며 상용 배포 전 법률 검토가 필요합니다."
    },
    {
      "title": "메뉴 및 이용자 후기",
      "body": "등록한 메뉴·상품명, 번역, 원화 가격, 판매 여부는 가게 심사 승인 후 공개됩니다. 학습자가 선택적으로 제출한 후기는 운영자 검토 후 공개되며 사업자는 작성자 이메일·계정 식별자를 받지 않습니다. 후기는 실제 방문을 인증한 자료가 아닙니다. 메뉴를 수정하면 가게 정보를 다시 심사합니다."
    },
    {
      "title": "서버·사진 보관 안내",
      "body": "Cloudflare Workers·D1·R2를 이용하여 계정, 학습·가게 데이터와 사진을 처리합니다. 접속 IP는 요청 제한을 위한 해시값으로 잠시 저장하며 토큰 원문은 서버 DB에 저장하지 않습니다. 탈퇴 시 데이터와 사진 접근을 차단하고, 사진 파일은 정기 삭제 작업으로 제거합니다. 삭제 데이터가 D1 복구 이력에 최대 7일 남을 수 있습니다. 국외 처리의 국가·수탁자 세부 정보와 운영자 법적 정보는 정식 가입 제공 전에 확정해 별도로 안내합니다."
    }
  ],
  "ko": [
    {
      "title": "수집 항목",
      "body": "Google 계정의 식별자·이메일, 닉네임, 계정 유형·언어·동의 이력, 가게 등록 정보, 계정에 연결된 학습 기록(간판별 응답, 학습 시각, 힌트 사용, 뜻 확인 결과)을 처리합니다. 비밀번호·연락처·정밀 위치는 수집하지 않습니다."
    },
    {
      "title": "이용 목적",
      "body": "로그인, 가입 이어 하기, 학습 동기화, 가게 관리, 보안과 문의 대응에 사용합니다. 선택적 통계 동의 시 가게 노출·열람·메뉴 확인·저장·지도·웹사이트 열기와 학습 회차·화면 종류·표시 시간을 처리해 중복을 제외한 통계를 집계하며 동의하지 않아도 학습할 수 있습니다."
    },
    {
      "title": "보관과 권리",
      "body": "계정 정보는 탈퇴 시 삭제합니다. 미완료 가입은 7일, 요청 기록은 30일, 분석 이벤트·보안 감사 기록은 90일 후 삭제합니다. 동의 철회·열람·정정·삭제 문의: owner@example.invalid. 운영자 법적 정보와 실제 위탁·국외 처리 정보는 배포 전 확정해야 합니다. 개발용 문안입니다."
    },
    {
      "title": "선택적 후기 작성",
      "body": "후기를 작성하면 닉네임, 별점, 본문, 작성 언어와 수정 시각을 처리하며 운영자 검토 후 공개합니다. 작성 전 공개 안내에 별도로 동의하며 학습에는 필요하지 않습니다. 수정 시 다시 검토하고, 직접 삭제하거나 탈퇴하면 후기를 삭제합니다. 신고는 계정과 연결해 처리하며 해당 후기 삭제 시 함께 삭제합니다. 연락처 등 개인정보를 본문에 적지 마세요."
    },
    {
      "title": "서버·사진 보관 안내",
      "body": "Cloudflare Workers·D1·R2를 이용하여 계정, 학습·가게 데이터와 사진을 처리합니다. 접속 IP는 요청 제한을 위한 해시값으로 잠시 저장하며 토큰 원문은 서버 DB에 저장하지 않습니다. 탈퇴 시 데이터와 사진 접근을 차단하고, 사진 파일은 정기 삭제 작업으로 제거합니다. 삭제 데이터가 D1 복구 이력에 최대 7일 남을 수 있습니다. 국외 처리의 국가·수탁자 세부 정보와 운영자 법적 정보는 정식 가입 제공 전에 확정해 별도로 안내합니다."
    }
  ],
  "ja": [
    {
      "title": "収集する情報",
      "body": "Google のアカウント識別子とメールアドレス、ニックネーム、アカウントの種類、言語、同意履歴、店舗情報、アカウントに紐づく学習記録（看板への回答、学習日時、ヒント使用、意味の確認結果）を取り扱います。パスワード、連絡先、正確な位置情報は収集しません。"
    },
    {
      "title": "利用目的",
      "body": "ログイン、登録の再開、学習記録の同期、店舗管理、セキュリティ、お問い合わせ対応に利用します。任意の利用状況の共有に同意した場合、店舗の表示・閲覧・メニュー確認・保存、地図やウェブサイトを開いた回数を集計します。重複を区別するため、仮名化したアカウント識別子、学習セッション、画面の種類、表示時間を処理します。同意しなくても学習できます。"
    },
    {
      "title": "保存期間とお問い合わせ",
      "body": "退会時にアカウント情報を削除します。未完了の登録は7日、リクエスト記録は30日、分析イベントと監査記録は90日で削除します。確認・訂正・削除・同意の撤回: owner@example.invalid。正式な運営者情報や委託先・国外処理の情報は公開前に確定します。開発用の案内です。"
    },
    {
      "title": "任意の口コミ投稿",
      "body": "口コミを投稿すると、ニックネーム、評価、本文、投稿言語、更新日時を取り扱い、運営者の確認後に公開します。投稿前に公開内容を確認して同意します。学習に投稿は必要ありません。編集後は再確認し、削除や退会時に口コミを削除します。通報はアカウントに紐づけ、対象の口コミが削除されると削除します。連絡先などの個人情報は書かないでください。"
    },
    {
      "title": "サーバーと写真の保管",
      "body": "アカウント、学習・店舗情報、写真の処理にCloudflare Workers、D1、R2を使用します。リクエスト制限のため、IPアドレスのハッシュ値を短時間保存します。セッショントークンの原文はDBに保存しません。退会時にデータと写真へのアクセスを停止し、写真ファイルは定期処理で削除します。削除済みデータがD1の復元履歴に最大7日間残る場合があります。正式な登録受付前に、運営者の法的情報、国外処理先の国や委託先の詳細を確定し、別途お知らせします。"
    }
  ],
  "en": [
    {
      "title": "Information we collect",
      "body": "Your Google account identifier and email, nickname, account type, language and consent history, shop information, and study records linked to your account (sign responses, study times, hint use, and meaning-check results). We do not collect your password, contacts, or precise location."
    },
    {
      "title": "How we use it",
      "body": "We use this information for sign-in, resuming registration, syncing progress, managing shops, security, and support. If you opt in to analytics, we count shop impressions, detail and menu views, saves, and map and website opens. We process a pseudonymous account identifier, study session, screen type, and display duration to distinguish repeat activity. Learning does not require analytics consent."
    },
    {
      "title": "Retention and your choices",
      "body": "Account data is deleted when you delete your account. Incomplete registrations expire after 7 days, request logs after 30 days, and analytics events and audit records after 90 days. Contact owner@example.invalid to access, correct, delete, or withdraw consent. Legal operator details and actual processors and international transfers must be confirmed before launch. This is a development notice."
    },
    {
      "title": "Optional reviews",
      "body": "If you submit a review, we process your nickname, rating, text, writing language and update time, and publish them after moderation. You agree to this disclosure before submitting. Reviews are not required for learning. Edits are reviewed again. Deleting your review or account removes the review. Reports are linked to your account and removed when the review is deleted. Do not include contact details or other personal information."
    },
    {
      "title": "Hosting and photo storage",
      "body": "We use Cloudflare Workers, D1 and R2 to process account, study and shop data and photos. A hash of your IP address is stored briefly to limit requests. Raw session tokens are not stored in our database. Account deletion removes access to your data and photos; photo files are removed by a scheduled cleanup. Deleted data may remain in D1 recovery history for up to 7 days. Legal operator details and specific international processing and processor information will be confirmed before registration opens."
    }
  ]
} as const;
