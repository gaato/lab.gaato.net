import { writable } from 'svelte/store';

export const supportedLocales = ['ja', 'en'] as const;
export type Locale = (typeof supportedLocales)[number];

export const defaultLocale: Locale = 'en';
export const localeStorageKey = 'lab.gaato.net.locale';

const ja = {
	'site.name': 'lab.gaato.net',
	'site.home': 'ツール一覧',
	'site.holodori': 'ホロドリ',
	'site.breadcrumbs': 'パンくずリスト',
	'site.language': '言語',
	'site.themeUseLight': 'ライトテーマに切り替え',
	'site.themeUseDark': 'ダークテーマに切り替え',
	'site.themeUseSystem': 'システム設定を使用',
	'site.footerLinks': 'プロジェクト情報',
	'site.source': 'ソースコード',
	'site.license': 'ライセンス',
	'site.thirdPartyNotices': '第三者ライセンス',
	'site.developer': '開発者',
	'site.shareTool': 'このツールを共有',
	'site.shareCopied': 'URLをコピーしました。',
	'site.shareFailed':
		'URLを共有できませんでした。ブラウザのアドレス欄からコピーしてください。',
	'language.ja': '日本語',
	'language.en': 'English',
	'home.title': 'lab.gaato.net',
	'home.description': 'lab.gaato.netのツール一覧。',
	'home.collection': 'ツール',
	'home.cellularAutomatonTitle': 'セル・オートマトン',
	'home.jellyGifTitle': 'ふにゃふにゃGIF',
	'home.discordVideoTitle': 'Discord向け動画圧縮',
	'home.eventPointTitle': 'ホロドリ：イベントPt調整',
	'home.highLowTitle': 'ホロドリ：ハイ&ロー手札判断',
	'automaton.title': 'セル・オートマトン | lab.gaato.net',
	'automaton.description':
		'任意のLife-likeルールでセル・オートマトンをブラウザー上で動かします。',
	'automaton.heading': 'セル・オートマトン',
	'automaton.summary':
		'任意のLife-likeルールを入力できます。キャンバス上でポインターを動かすとセルを追加します。',
	'automaton.controls': 'セル・オートマトンの操作',
	'automaton.rule': 'ルール',
	'automaton.apply': '適用',
	'automaton.ruleHelp': 'Life-likeのB/S記法で入力します（例：B3/S23）。',
	'automaton.ruleInvalid':
		'B…/S…の形式で、0から8までの数字を使用してください。',
	'automaton.pause': '一時停止',
	'automaton.resume': '再開',
	'automaton.step': '1世代進める',
	'automaton.reset': 'リセット',
	'automaton.addSeed': '種を追加',
	'automaton.custom': 'カスタム',
	'automaton.reducedMotion': 'システム設定により、自動再生を停止しています。',
	'automaton.forcedColors':
		'強制カラーモードではセル・オートマトンを利用できません。',
	'automaton.unavailable':
		'このブラウザーではセル・オートマトンを利用できません。',
	'automaton.canvasLabel':
		'セル・オートマトンのアニメーション：{name} {notation}',
	'jellyGif.title': 'ふにゃふにゃGIF | lab.gaato.net',
	'jellyGif.description':
		'静止画像を揺れるループGIFに、ブラウザーだけで変換します。',
	'jellyGif.heading': 'ふにゃふにゃGIF',
	'jellyGif.summary':
		'静止画像から、ふにゃふにゃと揺れるループGIFを作成します。画像はアップロードされず、すべての処理はブラウザー内で行われます。',
	'jellyGif.fileLabel': '画像ファイル',
	'jellyGif.dropHint': 'ドラッグ＆ドロップや貼り付けでも選択できます。',
	'jellyGif.decodeError':
		'画像を読み込めませんでした。対応している画像ファイルを選んでください。',
	'jellyGif.sourceInfo': '{name} · {width}×{height}',
	'jellyGif.controls': 'ふにゃふにゃ効果の設定',
	'jellyGif.mode': '効果',
	'jellyGif.modeWave': '波打つ',
	'jellyGif.modeShake': 'ぶるぶる',
	'jellyGif.modeSquish': '伸び縮み',
	'jellyGif.amplitude': '揺れ幅',
	'jellyGif.wavelength': '波長',
	'jellyGif.speed': '揺れの速さ',
	'jellyGif.speedValue': '{frames}フレーム・ループ{seconds}秒',
	'jellyGif.delay': 'フレーム間隔（1/100秒）',
	'jellyGif.fps': '{fps} fps',
	'jellyGif.direction': '方向',
	'jellyGif.directionHorizontal': '横',
	'jellyGif.directionVertical': '縦',
	'jellyGif.directionBoth': '縦横',
	'jellyGif.background': '背景',
	'jellyGif.backgroundNone': 'なし',
	'jellyGif.backgroundColor': '色',
	'jellyGif.backgroundImage': '画像',
	'jellyGif.previewLabel': '{name}のプレビュー',
	'jellyGif.previewPlay': '再生',
	'jellyGif.previewPause': '一時停止',
	'jellyGif.reducedMotion':
		'システムが視差効果を減らす設定のため、自動再生を停止しています。',
	'jellyGif.generate': 'GIFを作成',
	'jellyGif.generating': '生成中… {percent}%',
	'jellyGif.cancel': 'キャンセル',
	'jellyGif.estimatedSize': '推定サイズ：約{size}',
	'jellyGif.outputSize':
		'{width}×{height} px、{frames}フレーム、{seconds}秒のループ',
	'jellyGif.done': 'GIFの準備ができました（{size}）',
	'jellyGif.resultAlt': '作成したふにゃふにゃGIF',
	'jellyGif.download': 'GIFをダウンロード',
	'jellyGif.share': 'GIFを共有',
	'jellyGif.shareVideo': '動画を共有',
	'jellyGif.shareFailed': '共有できませんでした。',
	'jellyGif.video': '動画として書き出す',
	'jellyGif.videoBackground': '背景色',
	'jellyGif.videoWhite':
		'背景が「なし」の場合、動画では透明部分が白になります。変えるには上の「背景」で色か画像を選んでください。',
	'jellyGif.videoUsesBackground':
		'動画には上で選んだ背景がそのまま使われます。',
	'jellyGif.record': '動画を録画',
	'jellyGif.recording': '録画中… {completed}/{total}',
	'jellyGif.videoDone': '動画の準備ができました（{size}）',
	'jellyGif.videoDownload': '動画をダウンロード',
	'jellyGif.videoAlt': '作成したふにゃふにゃ動画',
	'jellyGif.videoUnsupported':
		'このブラウザーでは動画の書き出しに対応していません。',
	'jellyGif.videoInterrupted': 'タブが非表示になったため、録画を停止しました。',
	'jellyGif.videoNote':
		'録画はリアルタイムで行われて1ループ分の時間がかかり、形式はブラウザーによって異なります。',
	'jellyGif.encodeError':
		'GIFを作成できませんでした。設定を変えてもう一度お試しください。',
	'jellyGif.workerUnavailable':
		'このブラウザーではGIF作成処理を開始できません。',
	'jellyGif.tooLarge':
		'この設定では画像が大きすぎます。フレーム数か画像サイズを小さくしてください。',
	'jellyGif.pixelUnit': 'px',
	'jellyGif.empty': '画像を選ぶと、ここにプレビューが表示されます。',
	'discordVideo.title': 'Discord向け動画圧縮 | lab.gaato.net',
	'discordVideo.description':
		'Discordへの投稿サイズに合わせて、動画をブラウザー内でMP4に圧縮します。',
	'discordVideo.heading': 'Discord向け動画圧縮',
	'discordVideo.summary':
		'動画をDiscordに投稿できるサイズのMP4へ圧縮します。動画はアップロードされず、すべての処理はお使いのブラウザー内で行われます。',
	'discordVideo.unofficial':
		'Discord非公式のツールです。Discord Inc.とは関係ありません。',
	'discordVideo.fileLabel': '動画ファイル',
	'discordVideo.dropHint':
		'ドラッグ＆ドロップや貼り付けでも選択できます。MP4、MOV、WebM、MKV、AVI、WMV、FLV、MPEGなどに対応しています。',
	'discordVideo.inspecting': '動画を確認しています…',
	'discordVideo.inspected': '{name}を読み込みました。',
	'discordVideo.sourceInfo':
		'{name} · {size} · {duration}秒 · {width}×{height} · {codec}',
	'discordVideo.audioInfo': '音声：{codec}、{channels}ch、{rate} Hz',
	'discordVideo.noAudio': '音声なし',
	'discordVideo.settings': '圧縮設定',
	'discordVideo.target': '目標サイズ',
	'discordVideo.target20': '20 MiB — 通常（無料アカウント）',
	'discordVideo.target50': '50 MiB — Nitro Basic / サーバーブースト レベル2',
	'discordVideo.target100': '100 MiB — サーバーブースト レベル3',
	'discordVideo.targetCustom': 'カスタム',
	'discordVideo.customTarget': 'カスタムサイズ（MiB）',
	'discordVideo.customTargetHint': '0.1 MiB以上。小数も入力できます。',
	'discordVideo.trim': '切り抜き',
	'discordVideo.trimStart': '開始（秒）',
	'discordVideo.trimEnd': '終了（秒）',
	'discordVideo.trimError':
		'開始は0以上、終了は動画の長さ以下で、開始より後にしてください。',
	'discordVideo.keepAudio': '音声を残す',
	'discordVideo.background': '背景色',
	'discordVideo.backgroundBlack': '黒',
	'discordVideo.backgroundWhite': '白',
	'discordVideo.plan': '圧縮予定',
	'discordVideo.planVideo': '{width}×{height}、{fps} fps、映像 {bitrate} kbps',
	'discordVideo.planAudioNone': '音声なし',
	'discordVideo.planAudioCopy': '音声 {bitrate} kbps以下（再圧縮なし）',
	'discordVideo.planAudioEncode': '音声 {codec} {bitrate} kbpsへ再圧縮',
	'discordVideo.tooSmall':
		'この目標サイズでは画質の最低ラインを下回ります。目安として{size}以上にしてください。',
	'discordVideo.alreadyFits':
		'元の動画はすでに選択した目標サイズ以下です。必要ならそのまま圧縮できます。',
	'discordVideo.compress': '動画を圧縮',
	'discordVideo.cancel': 'キャンセル',
	'discordVideo.phaseInspect': '動画を確認中',
	'discordVideo.phaseLoading': 'デコーダを読み込み中（約1 MB）',
	'discordVideo.phaseEncode': '映像を圧縮中',
	'discordVideo.phaseMux': 'MP4を仕上げ中',
	'discordVideo.progress': '{phase}… {percent}%',
	'discordVideo.done': '圧縮が完了しました（{size} / 目標 {target}）',
	'discordVideo.exceeded':
		'3回調整しましたが目標サイズを超えました。最も小さい結果（{size}）を表示しています。',
	'discordVideo.audioDropped':
		'音声（{codec}）に対応していないため、圧縮した動画には音声がありません。',
	'discordVideo.preview': '圧縮した動画のプレビュー',
	'discordVideo.download': 'MP4をダウンロード',
	'discordVideo.share': '動画を共有',
	'discordVideo.shareFailed': '動画を共有できませんでした。',
	'discordVideo.unsupported':
		'このブラウザーでは動画圧縮を利用できません。最新版のChromium系ブラウザーをお試しください。',
	'discordVideo.containerUnsupported': 'この動画形式には対応していません。',
	'discordVideo.codecUnsupported':
		'この動画のコーデック（{codec}）には対応していません。',
	'discordVideo.decodeUnsupported':
		'このブラウザーでは{codec}を再生用に読み込めません。',
	'discordVideo.encodeUnsupported':
		'このブラウザーでは{codec}への圧縮に対応していません。',
	'discordVideo.invalidFile':
		'動画を読み込めませんでした。別の動画ファイルをお試しください。',
	'discordVideo.cancelled': '圧縮をキャンセルしました。',
	'holodori.title': 'ホロドリ | lab.gaato.net',
	'holodori.description': 'ホロドリのツール一覧。',
	'holodori.hashtag': '#ホロドリ',
	'holodori.collection': 'ホロドリ',
	'holodori.eventPointTitle': 'イベントPt調整',
	'holodori.highLowTitle': 'ハイ&ロー手札判断',
	'holodori.unofficial':
		'非公式のファンメイドツールです。カバー株式会社およびゲーム運営元とは関係ありません。',
	'event.title': 'ホロドリ：イベントPt調整 | lab.gaato.net',
	'event.description':
		'ホロライブ ドリームスのイベントPtを、ホッピンロープで目標値に合わせる手順を計算します。',
	'event.unofficial':
		'非公式のファンメイドツールです。カバー株式会社およびゲーム運営元とは関係ありません。',
	'event.heading': 'イベントPt調整',
	'event.summary':
		'ホッピンロープの成功回数を組み合わせて、目標Ptに合わせます。イベントPtブースト使用時は未対応です。',
	'event.formLegend': '条件',
	'event.currentLabel': '現在Pt',
	'event.targetLabel': '目標Pt',
	'event.bonusLabel': 'イベントボーナス',
	'event.bonusUnit': '%',
	'event.bonusHint':
		'通常は、所持している対象カード1枚につき20%です。ホッピンロープがボーナス対象の場合は、その倍率も加えます。',
	'event.passportLabel': 'ホロパスポートを使用',
	'event.passportHint': '獲得Ptが2倍になります。',
	'event.limitLegend': '探索範囲',
	'event.maxJumpsLabel': '1プレイの最大成功回数',
	'event.maxJumpsHint': '止められる最大回数を指定します。',
	'event.maxRunsLabel': '最大プレイ数',
	'event.maxRunsHint': '1〜20プレイ。',
	'event.calculate': '計算',
	'event.resultHeading': '計算結果',
	'event.emptyBody': '条件を入力して「計算」を押してください。',
	'event.delta': 'あと {points} Pt',
	'event.planCountOne': '{count}件の手順が見つかりました。',
	'event.planCount': '{count}件の手順が見つかりました。',
	'event.noPlayHeading': 'すでに目標Ptです',
	'event.noPlayBody': '追加のプレイは必要ありません。',
	'event.planLabel': '候補 {index}',
	'event.playsOne': '{count}プレイ',
	'event.plays': '{count}プレイ',
	'event.totalJumpsOne': '成功回数の合計 {count}回',
	'event.totalJumps': '成功回数の合計 {count}回',
	'event.actionOne': '{jumps}回成功',
	'event.action': '{jumps}回成功',
	'event.actionRepeatedOne': '{jumps}回成功を{count}回',
	'event.actionRepeated': '{jumps}回成功を{count}回',
	'event.actionReward': '1プレイ {points} Pt',
	'event.planReward': '合計 {points} Pt',
	'event.queryIgnored':
		'URL内の値が無効または不足しているため、計算には使用していません。入力内容を確認してください。',
	'event.inferred': '公開実測表にない回数は式で推定しています。',
	'event.targetBelow':
		'目標Ptは現在Pt以上にしてください。Ptを減らす計算には対応していません。',
	'event.unreachable':
		'指定した範囲では完全一致する手順が見つかりませんでした。最大成功回数か最大プレイ数を増やしてください。',
	'event.outOfRange':
		'指定した値が探索可能な範囲を超えています。入力内容を確認してください。',
	'event.invalidInput': '入力値を確認してください。',
	'event.searchLimitExceeded':
		'探索量が上限に達したため、計算を打ち切りました。最大成功回数か最大プレイ数を小さくしてください。',
	'event.errorRequired': '入力が必要です。',
	'event.errorPoint':
		'0以上の整数を入力してください。全角数字とカンマも使用できます。',
	'event.errorBonus': '0以上の割合を、0.1%単位までで入力してください。',
	'event.errorMaxJumps': '0から100までの整数を入力してください。',
	'event.errorMaxRuns': '1から20までの整数を入力してください。',
	'event.formErrorSummary': '入力内容を確認してください。',
	'event.formulaHeading': '計算式',
	'event.formulaIntro':
		'イベントPtブーストを使用しない場合の獲得Ptには次の式を使います。',
	'event.formulaBase': '基礎Pt = 45 + ceil(13 × 成功回数 ÷ 10)',
	'event.formulaReward':
		'獲得Pt = パスポート倍率 × ceil(基礎Pt × (1000 + ボーナスpermil) ÷ 1000)',
	'event.formulaBoundary':
		'0〜70回、80回、90回、100回は公開実測値と一致します。ほかの回数は同じ式で推定します。',
	'event.source': '実測表',
	'event.serverNote':
		'実際の報酬はゲームサーバーが決定します。このツールは観測値から計算を再現するものです。',
	'event.boostNote': 'イベントPtブースト使用時は未対応です。',
	'highLow.title': 'ホロドリ：ハイ&ロー手札判断 | lab.gaato.net',
	'highLow.description':
		'カードオブグリードの5枚から、残すカードを計算します。',
	'highLow.heading': 'ハイ&ロー手札判断',
	'highLow.summary':
		'カードオブグリードの5枚を入力すると、残すカードを計算します。',
	'highLow.handLegend': '手札',
	'highLow.cardSlot': '{index}枚目',
	'highLow.emptyCard': '未選択',
	'highLow.activeCard': '選択中',
	'highLow.rankLegend': '数字',
	'highLow.suitLegend': 'スート',
	'highLow.joker': 'JOKER',
	'highLow.clearCard': 'このカードを消す',
	'highLow.clearAll': 'すべて消す',
	'highLow.duplicateCard': 'そのカードはすでに選ばれています。',
	'highLow.resultHeading': 'おすすめ',
	'highLow.waiting': '5枚を選んでください。',
	'highLow.waitingCount': 'あと{count}枚',
	'highLow.calculating': '計算中',
	'highLow.analysisError':
		'計算できませんでした。もう一度カードを選び直してください。',
	'highLow.keep': '残す',
	'highLow.replace': '入れ替え',
	'highLow.keepCount': '{count}枚を残す',
	'highLow.replaceAll': 'すべて入れ替え',
	'highLow.tied': '同率の候補が{count}通りあります。',
	'highLow.totalExpected': '総合期待払い戻し',
	'highLow.totalExpectedHint': 'High & Lowを含む1ゲームの期待値',
	'highLow.hitRate': '役成立率',
	'highLow.coins': '{value}コイン',
	'highLow.detailsHeading': 'おすすめの内訳',
	'highLow.pokerExpected': 'ポーカー直後の期待払い戻し',
	'highLow.distribution': '役の分布',
	'highLow.handType': '役',
	'highLow.probability': '確率',
	'highLow.alternatives': '次の候補',
	'highLow.difference': '1位との差 {value}コイン',
	'highLow.methodHeading': '計算について',
	'highLow.methodIntro':
		'53枚のデッキから、全32通りの残し方と交換後の手札を比較しています。',
	'highLow.methodHighLow':
		'おすすめは、High & Lowで降りるタイミングまで最適化した期待払い戻し順です。',
	'highLow.methodLimit':
		'10,000コインからもう1回挑戦でき、10,000超で終了する条件は含みます。1日20,000コイン上限は含みません。',
	'highLow.daily.heading': '今日の3万ルート',
	'highLow.daily.summary':
		'カードを交換した後、実際に成立した役を選んでください。',
	'highLow.daily.statusLabel': '本日のHigh & Low進捗',
	'highLow.daily.received': '本日の受取済み',
	'highLow.daily.progress': '{value} / {target}コイン',
	'highLow.daily.next': '次の目安',
	'highLow.daily.historyLink': '履歴・過去分を入力',
	'highLow.daily.building': 'まずは最終ゲーム前の小計を作ります',
	'highLow.daily.ready': '次の有効役で3万を狙える範囲です',
	'highLow.daily.reached': '3万コイン以上に到達しました',
	'highLow.daily.closedBelow': '3万未満で本日のプレイ上限に達しました',
	'highLow.daily.handLabel': '交換後に成立した役',
	'highLow.daily.handPlaceholder': '役を選択',
	'highLow.daily.actualDoubleUpsLabel': '実際に受け取った成功回数',
	'highLow.daily.actualDoubleUpsPlaceholder': '払い戻し後に選択',
	'highLow.daily.doubleUpsOption': '{count}回成功',
	'highLow.daily.recommended': '目標',
	'highLow.daily.forced': '強制終了',
	'highLow.daily.recommendFinish':
		'{count}回成功まで続けて{payout}コインを受け取ると、合計{total}コインで3万に到達します。',
	'highLow.daily.recommendReady':
		'{count}回成功で{payout}コインを受け取り、合計{total}コインにします。次の有効役で3万を狙える範囲です。',
	'highLow.daily.recommendProgress':
		'{count}回成功で{payout}コインを受け取り、合計{total}コインへ進めます。',
	'highLow.daily.selectHand': '成立した役を選ぶと降りどころを表示します。',
	'highLow.daily.preview': '{payout}コイン → 本日合計 {total}コイン',
	'highLow.daily.blockedWarning':
		'この受取額では3万未満のまま本日のプレイが終了します。',
	'highLow.daily.record': 'この受取額を記録',
	'highLow.daily.failedHint':
		'役なし・ワンペア・High & Low失敗は記録せず、次のゲームへ進めます。',
	'highLow.daily.nextGame': '手札を消して次のゲームへ',
	'highLow.daily.history': '本日の履歴',
	'highLow.daily.historyEmpty': '受取履歴はまだありません。',
	'highLow.daily.historyItem': '{hand}・{count}回成功',
	'highLow.daily.importedHistoryItem': '旧版から移行した受取額',
	'highLow.daily.remove': '取り消す',
	'highLow.daily.reset': '今日の記録を消す',
	'highLow.daily.resetConfirm': 'もう一度押して消す',
	'highLow.daily.storageError':
		'ブラウザに記録を保存できませんでした。このページを閉じると失われます。',
	'highLow.daily.pastHint':
		'今日すでに受け取った分も、同じ役と実績回数の入力から追加できます。',
	'highLow.daily.resetNote':
		'記録は毎日5:00（日本時間）に自動で切り替わります。',
	'highLow.daily.methodNote':
		'これは実現した役から選ぶ実用ルートです。日全体の到達確率を最適化するものではありません。',
	'highLow.hand.none': '役なし',
	'highLow.hand.onePair': 'ワンペア',
	'highLow.hand.twoPair': 'ツーペア',
	'highLow.hand.threeCard': 'スリーカード',
	'highLow.hand.straight': 'ストレート',
	'highLow.hand.flush': 'フラッシュ',
	'highLow.hand.fullHouse': 'フルハウス',
	'highLow.hand.fourCard': 'フォーカード',
	'highLow.hand.straightFlush': 'ストレートフラッシュ',
	'highLow.hand.royalStraightFlush': 'ロイヤルフラッシュ',
	'highLow.hand.fiveCard': 'ファイブカード',
	'highLow.suit.spade': 'スペード',
	'highLow.suit.heart': 'ハート',
	'highLow.suit.diamond': 'ダイヤ',
	'highLow.suit.club': 'クラブ',
	'error.notFoundTitle': 'ページが見つかりません | lab.gaato.net',
	'error.genericTitle': 'エラー | lab.gaato.net',
	'error.notFoundDescription': '指定されたページは見つかりませんでした。',
	'error.genericDescription': 'ページの表示中に問題が発生しました。',
	'error.notFoundHeading': 'ページが見つかりません',
	'error.genericHeading': '問題が発生しました',
	'error.notFoundBody': 'URLを確認するか、ツール一覧へ戻ってください。',
	'error.genericBody': 'しばらくしてから、もう一度お試しください。',
	'error.backHome': 'ツール一覧へ戻る'
} as const;

export type MessageKey = keyof typeof ja;
type Catalog = Record<MessageKey, string>;

const en: Catalog = {
	'site.name': 'lab.gaato.net',
	'site.home': 'All tools',
	'site.holodori': 'hololive Dreams',
	'site.breadcrumbs': 'Breadcrumb',
	'site.language': 'Language',
	'site.themeUseLight': 'Use light theme',
	'site.themeUseDark': 'Use dark theme',
	'site.themeUseSystem': 'Use system theme',
	'site.footerLinks': 'Project information',
	'site.source': 'Source',
	'site.license': 'License',
	'site.thirdPartyNotices': 'Third-party notices',
	'site.developer': 'Developer',
	'site.shareTool': 'Share this tool',
	'site.shareCopied': 'URL copied.',
	'site.shareFailed':
		'The URL could not be shared. Copy it from your browser address bar.',
	'language.ja': '日本語',
	'language.en': 'English',
	'home.title': 'lab.gaato.net',
	'home.description': 'Tools on lab.gaato.net.',
	'home.collection': 'Tools',
	'home.cellularAutomatonTitle': 'Cellular Automaton',
	'home.jellyGifTitle': 'Jelly GIF maker',
	'home.discordVideoTitle': 'Video compressor for Discord',
	'home.eventPointTitle': 'hololive Dreams: Event Pt calculator',
	'home.highLowTitle': 'hololive Dreams: High & Low hand advisor',
	'automaton.title': 'Cellular Automaton | lab.gaato.net',
	'automaton.description':
		'Run a cellular automaton with any Life-like rule in your browser.',
	'automaton.heading': 'Cellular Automaton',
	'automaton.summary':
		'Enter any Life-like rule. Move the pointer over the canvas to add cells.',
	'automaton.controls': 'Cellular automaton controls',
	'automaton.rule': 'Rule',
	'automaton.apply': 'Apply',
	'automaton.ruleHelp': 'Life-like B/S notation, for example B3/S23.',
	'automaton.ruleInvalid': 'Use B…/S… notation with digits from 0 through 8.',
	'automaton.pause': 'Pause',
	'automaton.resume': 'Resume',
	'automaton.step': 'Step one generation',
	'automaton.reset': 'Reset',
	'automaton.addSeed': 'Add seed',
	'automaton.custom': 'Custom',
	'automaton.reducedMotion':
		'Automatic motion is disabled by your system preference.',
	'automaton.forcedColors':
		'Cellular automaton is unavailable in forced-colors mode.',
	'automaton.unavailable': 'Cellular automaton is unavailable in this browser.',
	'automaton.canvasLabel':
		'Animated cellular automaton using {name} {notation}',
	'jellyGif.title': 'Jelly GIF maker | lab.gaato.net',
	'jellyGif.description':
		'Turn a still image into a wobbling, looping GIF entirely in your browser.',
	'jellyGif.heading': 'Jelly GIF maker',
	'jellyGif.summary':
		'Turn a still image into a delightfully wobbly looping GIF. Nothing is uploaded; everything runs locally in your browser.',
	'jellyGif.fileLabel': 'Image file',
	'jellyGif.dropHint': 'You can also drag and drop or paste an image.',
	'jellyGif.decodeError':
		'The image could not be opened. Choose a supported image file.',
	'jellyGif.sourceInfo': '{name} · {width}×{height}',
	'jellyGif.controls': 'Wobble settings',
	'jellyGif.mode': 'Effect',
	'jellyGif.modeWave': 'Wave',
	'jellyGif.modeShake': 'Shake',
	'jellyGif.modeSquish': 'Squish',
	'jellyGif.amplitude': 'Amplitude',
	'jellyGif.wavelength': 'Wavelength',
	'jellyGif.speed': 'Wobble speed',
	'jellyGif.speedValue': '{frames} frames · {seconds} s loop',
	'jellyGif.delay': 'Frame delay (1/100 s)',
	'jellyGif.fps': '{fps} fps',
	'jellyGif.direction': 'Direction',
	'jellyGif.directionHorizontal': 'Horizontal',
	'jellyGif.directionVertical': 'Vertical',
	'jellyGif.directionBoth': 'Both',
	'jellyGif.background': 'Background',
	'jellyGif.backgroundNone': 'None',
	'jellyGif.backgroundColor': 'Colour',
	'jellyGif.backgroundImage': 'Image',
	'jellyGif.previewLabel': '{name} preview',
	'jellyGif.previewPlay': 'Play',
	'jellyGif.previewPause': 'Pause',
	'jellyGif.reducedMotion':
		'Autoplay is off because your system prefers reduced motion.',
	'jellyGif.generate': 'Generate GIF',
	'jellyGif.generating': 'Generating… {percent}%',
	'jellyGif.cancel': 'Cancel',
	'jellyGif.estimatedSize': 'Estimated size: about {size}',
	'jellyGif.outputSize':
		'{width}×{height} px, {frames} frames, {seconds} s loop',
	'jellyGif.done': 'GIF ready ({size})',
	'jellyGif.resultAlt': 'Generated jelly GIF',
	'jellyGif.download': 'Download GIF',
	'jellyGif.share': 'Share GIF',
	'jellyGif.shareVideo': 'Share video',
	'jellyGif.shareFailed': 'Sharing failed.',
	'jellyGif.video': 'Export as video',
	'jellyGif.videoBackground': 'Background colour',
	'jellyGif.videoWhite':
		'With background set to none, the video fills transparent areas with white. Choose a colour or image under Background above to change it.',
	'jellyGif.videoUsesBackground':
		'The video uses the background selected above.',
	'jellyGif.record': 'Record video',
	'jellyGif.recording': 'Recording… {completed}/{total}',
	'jellyGif.videoDone': 'Video ready ({size})',
	'jellyGif.videoDownload': 'Download video',
	'jellyGif.videoAlt': 'Generated jelly video',
	'jellyGif.videoUnsupported': 'Video export is not supported in this browser.',
	'jellyGif.videoInterrupted': 'Recording stopped because the tab was hidden.',
	'jellyGif.videoNote':
		'Recording happens in real time and takes as long as one loop; the format depends on the browser.',
	'jellyGif.encodeError':
		'The GIF could not be generated. Change the settings and try again.',
	'jellyGif.workerUnavailable':
		'GIF generation is unavailable in this browser.',
	'jellyGif.tooLarge':
		'This image is too large for these settings. Reduce the frame count or image size.',
	'jellyGif.pixelUnit': 'px',
	'jellyGif.empty': 'Choose an image to see a preview here.',
	'discordVideo.title': 'Video compressor for Discord | lab.gaato.net',
	'discordVideo.description':
		'Compress a video to an MP4 sized for Discord, entirely in your browser.',
	'discordVideo.heading': 'Video compressor for Discord',
	'discordVideo.summary':
		'Compress a video to an MP4 that fits a Discord upload limit. Your video is never uploaded; all processing stays locally in your browser.',
	'discordVideo.unofficial':
		'This is an unofficial tool and is not affiliated with Discord Inc.',
	'discordVideo.fileLabel': 'Video file',
	'discordVideo.dropHint':
		'You can also drag and drop or paste a video. Supported formats include MP4, MOV, WebM, MKV, AVI, WMV, FLV, and MPEG.',
	'discordVideo.inspecting': 'Inspecting video…',
	'discordVideo.inspected': 'Loaded {name}.',
	'discordVideo.sourceInfo':
		'{name} · {size} · {duration} s · {width}×{height} · {codec}',
	'discordVideo.audioInfo': 'Audio: {codec}, {channels} ch, {rate} Hz',
	'discordVideo.noAudio': 'No audio',
	'discordVideo.settings': 'Compression settings',
	'discordVideo.target': 'Target size',
	'discordVideo.target20': '20 MiB — default (free accounts)',
	'discordVideo.target50': '50 MiB — Nitro Basic / server boost level 2',
	'discordVideo.target100': '100 MiB — server boost level 3',
	'discordVideo.targetCustom': 'Custom',
	'discordVideo.customTarget': 'Custom size (MiB)',
	'discordVideo.customTargetHint': 'At least 0.1 MiB; decimals are allowed.',
	'discordVideo.trim': 'Trim',
	'discordVideo.trimStart': 'Start (seconds)',
	'discordVideo.trimEnd': 'End (seconds)',
	'discordVideo.trimError':
		'Start must be at least 0; end must be later than start and no later than the video duration.',
	'discordVideo.keepAudio': 'Keep audio',
	'discordVideo.background': 'Background colour',
	'discordVideo.backgroundBlack': 'Black',
	'discordVideo.backgroundWhite': 'White',
	'discordVideo.plan': 'Compression plan',
	'discordVideo.planVideo': '{width}×{height}, {fps} fps, video {bitrate} kbps',
	'discordVideo.planAudioNone': 'No audio',
	'discordVideo.planAudioCopy':
		'Audio up to {bitrate} kbps (copied without re-encoding)',
	'discordVideo.planAudioEncode':
		'Audio re-encoded as {codec} at {bitrate} kbps',
	'discordVideo.tooSmall':
		'This target is below the quality floor. Use about {size} or more.',
	'discordVideo.alreadyFits':
		'The source already fits the selected target. You can still compress it.',
	'discordVideo.compress': 'Compress video',
	'discordVideo.cancel': 'Cancel',
	'discordVideo.phaseInspect': 'Inspecting video',
	'discordVideo.phaseLoading': 'Loading decoders (about 1 MB)',
	'discordVideo.phaseEncode': 'Compressing video',
	'discordVideo.phaseMux': 'Finishing MP4',
	'discordVideo.progress': '{phase}… {percent}%',
	'discordVideo.done': 'Compression finished ({size} / {target} target)',
	'discordVideo.exceeded':
		'The result was still over target after three attempts. Showing the smallest result ({size}).',
	'discordVideo.audioDropped': 'Unsupported audio ({codec}) was omitted.',
	'discordVideo.preview': 'Compressed video preview',
	'discordVideo.download': 'Download MP4',
	'discordVideo.share': 'Share video',
	'discordVideo.shareFailed': 'The video could not be shared.',
	'discordVideo.unsupported':
		'Video compression is unavailable in this browser. Try a current Chromium-based browser.',
	'discordVideo.containerUnsupported': 'This video format is unsupported.',
	'discordVideo.codecUnsupported': 'The video codec ({codec}) is unsupported.',
	'discordVideo.decodeUnsupported': 'This browser cannot decode {codec}.',
	'discordVideo.encodeUnsupported': 'This browser cannot encode {codec}.',
	'discordVideo.invalidFile':
		'The video could not be read. Try another video file.',
	'discordVideo.cancelled': 'Compression cancelled.',
	'holodori.title': 'hololive Dreams | lab.gaato.net',
	'holodori.description': 'Tools for hololive Dreams.',
	'holodori.hashtag': '#holodori',
	'holodori.collection': 'hololive Dreams',
	'holodori.eventPointTitle': 'Event Pt calculator',
	'holodori.highLowTitle': 'High & Low hand advisor',
	'holodori.unofficial':
		'These are unofficial fan-made tools. They are not affiliated with COVER Corporation or the game operator.',
	'event.title': 'hololive Dreams: Event Pt calculator | lab.gaato.net',
	'event.description':
		'Calculate Hoppin Rope runs that reach an exact Event Pt target in hololive Dreams.',
	'event.unofficial':
		'This is an unofficial fan-made tool. It is not affiliated with COVER Corporation or the game operator.',
	'event.heading': 'Event Pt calculator',
	'event.summary':
		'Combine Hoppin Rope success counts to reach the target Pt. Event Pt Boost is not supported.',
	'event.formLegend': 'Inputs',
	'event.currentLabel': 'Current Pt',
	'event.targetLabel': 'Target Pt',
	'event.bonusLabel': 'Event bonus',
	'event.bonusUnit': '%',
	'event.bonusHint':
		'Typically, each eligible card you own adds 20%. If Hoppin Rope itself has a bonus, add that too.',
	'event.passportLabel': 'Use Holo Passport',
	'event.passportHint': 'Doubles the reward.',
	'event.limitLegend': 'Search limits',
	'event.maxJumpsLabel': 'Maximum successes per run',
	'event.maxJumpsHint': 'Set the highest count you can stop at.',
	'event.maxRunsLabel': 'Maximum runs',
	'event.maxRunsHint': '1-20 runs.',
	'event.calculate': 'Calculate',
	'event.resultHeading': 'Result',
	'event.emptyBody': 'Enter the inputs, then select Calculate.',
	'event.delta': '{points} Pt remaining',
	'event.planCountOne': '{count} plan found.',
	'event.planCount': '{count} plans found.',
	'event.noPlayHeading': 'You are already at the target',
	'event.noPlayBody': 'No additional runs are needed.',
	'event.planLabel': 'Option {index}',
	'event.playsOne': '{count} run',
	'event.plays': '{count} runs',
	'event.totalJumpsOne': '{count} total success',
	'event.totalJumps': '{count} total successes',
	'event.actionOne': '{jumps} success',
	'event.action': '{jumps} successes',
	'event.actionRepeatedOne': '{jumps} success, {count} times',
	'event.actionRepeated': '{jumps} successes, {count} times',
	'event.actionReward': '{points} Pt per run',
	'event.planReward': '{points} Pt total',
	'event.queryIgnored':
		'The URL contains invalid or missing values, so it was not calculated. Check the form values.',
	'event.inferred':
		'Counts not in the published measurements are estimated with the formula.',
	'event.targetBelow':
		'Target Pt must be at least the current Pt. This tool cannot reduce your total.',
	'event.unreachable':
		'No exact plan was found within these limits. Increase the maximum successes or maximum runs.',
	'event.outOfRange':
		'A value is outside the supported search range. Check your inputs.',
	'event.invalidInput': 'Check the input values.',
	'event.searchLimitExceeded':
		'The search reached its work limit and stopped. Reduce the maximum successes or maximum runs.',
	'event.errorRequired': 'This field is required.',
	'event.errorPoint':
		'Enter a whole number of 0 or more. Full-width digits and commas are accepted.',
	'event.errorBonus':
		'Enter a percentage of 0 or more, with at most one decimal place.',
	'event.errorMaxJumps': 'Enter a whole number from 0 to 100.',
	'event.errorMaxRuns': 'Enter a whole number from 1 to 20.',
	'event.formErrorSummary': 'Check the highlighted fields.',
	'event.formulaHeading': 'Formula',
	'event.formulaIntro':
		'Rewards without Event Pt Boost use the following formula.',
	'event.formulaBase': 'Base Pt = 45 + ceil(13 × successes ÷ 10)',
	'event.formulaReward':
		'Reward Pt = Passport factor × ceil(Base Pt × (1000 + bonus permil) ÷ 1000)',
	'event.formulaBoundary':
		'The formula matches published measurements for 0-70, 80, 90, and 100 successes. Other counts are estimates.',
	'event.source': 'Measurements',
	'event.serverNote':
		'The game server decides the actual reward. This tool reconstructs the calculation from observed values.',
	'event.boostNote': 'Event Pt Boost is not supported.',
	'highLow.title': 'hololive Dreams: High & Low hand advisor | lab.gaato.net',
	'highLow.description':
		'Choose the five Card of Greed cards to calculate which cards to keep.',
	'highLow.heading': 'High & Low hand advisor',
	'highLow.summary':
		'Choose your five Card of Greed cards to calculate which ones to keep.',
	'highLow.handLegend': 'Hand',
	'highLow.cardSlot': 'Card {index}',
	'highLow.emptyCard': 'Not selected',
	'highLow.activeCard': 'Selected',
	'highLow.rankLegend': 'Rank',
	'highLow.suitLegend': 'Suit',
	'highLow.joker': 'JOKER',
	'highLow.clearCard': 'Clear this card',
	'highLow.clearAll': 'Clear all',
	'highLow.duplicateCard': 'That card is already in your hand.',
	'highLow.resultHeading': 'Recommendation',
	'highLow.waiting': 'Choose five cards.',
	'highLow.waitingCount': '{count} remaining',
	'highLow.calculating': 'Calculating',
	'highLow.analysisError':
		'The hand could not be calculated. Select the cards again.',
	'highLow.keep': 'Keep',
	'highLow.replace': 'Replace',
	'highLow.keepCount': 'Keep {count}',
	'highLow.replaceAll': 'Replace all',
	'highLow.tied': '{count} strategies are tied.',
	'highLow.totalExpected': 'Expected total payout',
	'highLow.totalExpectedHint':
		'Expected payout for one game including High & Low',
	'highLow.hitRate': 'Winning-hand rate',
	'highLow.coins': '{value} coins',
	'highLow.detailsHeading': 'Recommendation breakdown',
	'highLow.pokerExpected': 'Expected payout before High & Low',
	'highLow.distribution': 'Hand distribution',
	'highLow.handType': 'Hand',
	'highLow.probability': 'Probability',
	'highLow.alternatives': 'Next strategies',
	'highLow.difference': '{value} coins below first place',
	'highLow.methodHeading': 'Calculation',
	'highLow.methodIntro':
		'The calculator compares all 32 hold choices and every possible final hand from a 53-card deck.',
	'highLow.methodHighLow':
		'Recommendations are ranked by expected payout with an optimal stopping strategy for High & Low.',
	'highLow.methodLimit':
		'The calculation allows one more round at 10,000 coins and stops above 10,000. The 20,000-coin daily limit is not included.',
	'highLow.daily.heading': "Today's 30k route",
	'highLow.daily.summary':
		'After drawing replacements, choose the hand you actually made.',
	'highLow.daily.statusLabel': "Today's High & Low progress",
	'highLow.daily.received': 'Received today',
	'highLow.daily.progress': '{value} / {target} coins',
	'highLow.daily.next': 'Next step',
	'highLow.daily.historyLink': 'History and earlier cashouts',
	'highLow.daily.building': 'Build the subtotal before the final game',
	'highLow.daily.ready': 'The next paying hand can reach 30k',
	'highLow.daily.reached': 'Reached at least 30,000 coins',
	'highLow.daily.closedBelow': 'The daily limit was reached below 30,000',
	'highLow.daily.handLabel': 'Hand made after the draw',
	'highLow.daily.handPlaceholder': 'Choose a hand',
	'highLow.daily.actualDoubleUpsLabel':
		'Actual successful double-ups cashed out',
	'highLow.daily.actualDoubleUpsPlaceholder': 'Choose after cashing out',
	'highLow.daily.doubleUpsOption': '{count} successful',
	'highLow.daily.recommended': 'target',
	'highLow.daily.forced': 'forced cashout',
	'highLow.daily.recommendFinish':
		'Continue through {count} successful double-ups and cash out {payout} coins to finish at {total} coins.',
	'highLow.daily.recommendReady':
		'Cash out {payout} coins after {count} successful double-ups. The {total}-coin subtotal is ready for a 30k final run.',
	'highLow.daily.recommendProgress':
		'Cash out {payout} coins after {count} successful double-ups to move the subtotal to {total}.',
	'highLow.daily.selectHand':
		'Choose the hand you made to see where to cash out.',
	'highLow.daily.preview': '{payout} coins → {total} coins received today',
	'highLow.daily.blockedWarning':
		'This cashout would end the day below 30,000 coins.',
	'highLow.daily.record': 'Record this cashout',
	'highLow.daily.failedHint':
		'For no paying hand, One Pair, or a lost High & Low, record nothing and continue to the next game.',
	'highLow.daily.nextGame': 'Clear the hand and start the next game',
	'highLow.daily.history': "Today's history",
	'highLow.daily.historyEmpty': 'No cashouts have been recorded yet.',
	'highLow.daily.historyItem': '{hand} · {count} successful',
	'highLow.daily.importedHistoryItem':
		'Cashout imported from the previous version',
	'highLow.daily.remove': 'Undo',
	'highLow.daily.reset': "Clear today's record",
	'highLow.daily.resetConfirm': 'Press again to clear',
	'highLow.daily.storageError':
		'This browser could not save the record. It will be lost when this page closes.',
	'highLow.daily.pastHint':
		'Cashouts received earlier today can be added with the same hand and actual-result fields.',
	'highLow.daily.resetNote': 'The record resets every day at 05:00 JST.',
	'highLow.daily.methodNote':
		'This is a practical route from the hand already made, not a whole-day probability optimum.',
	'highLow.hand.none': 'No hand',
	'highLow.hand.onePair': 'One Pair',
	'highLow.hand.twoPair': 'Two Pair',
	'highLow.hand.threeCard': 'Three Card',
	'highLow.hand.straight': 'Straight',
	'highLow.hand.flush': 'Flush',
	'highLow.hand.fullHouse': 'Full House',
	'highLow.hand.fourCard': 'Four Card',
	'highLow.hand.straightFlush': 'Straight Flush',
	'highLow.hand.royalStraightFlush': 'Royal Flush',
	'highLow.hand.fiveCard': 'Five Card',
	'highLow.suit.spade': 'Spades',
	'highLow.suit.heart': 'Hearts',
	'highLow.suit.diamond': 'Diamonds',
	'highLow.suit.club': 'Clubs',
	'error.notFoundTitle': 'Page not found | lab.gaato.net',
	'error.genericTitle': 'Error | lab.gaato.net',
	'error.notFoundDescription': 'The requested page could not be found.',
	'error.genericDescription': 'A problem occurred while displaying this page.',
	'error.notFoundHeading': 'Page not found',
	'error.genericHeading': 'Something went wrong',
	'error.notFoundBody': 'Check the URL or return to the tool list.',
	'error.genericBody': 'Please wait a moment and try again.',
	'error.backHome': 'Back to all tools'
};

export const catalogs: Record<Locale, Catalog> = { ja, en };
export const locale = writable<Locale>(defaultLocale);

export function isLocale(value: string | null | undefined): value is Locale {
	return supportedLocales.includes(value as Locale);
}

export function localeFromLanguageTag(
	language: string | null | undefined
): Locale | null {
	if (!language) return null;
	const primary = language.trim().toLowerCase().split('-')[0];
	return isLocale(primary) ? primary : null;
}

export function resolveLocale(
	queryLanguage: string | null,
	storedLanguage: string | null,
	navigatorLanguages: readonly string[]
): Locale {
	if (isLocale(queryLanguage)) return queryLanguage;
	if (isLocale(storedLanguage)) return storedLanguage;

	for (const language of navigatorLanguages) {
		const candidate = localeFromLanguageTag(language);
		if (candidate) return candidate;
	}

	return defaultLocale;
}

export function translate(
	activeLocale: Locale,
	key: MessageKey,
	parameters: Record<string, string | number | bigint> = {}
): string {
	return catalogs[activeLocale][key].replace(
		/\{(\w+)\}/g,
		(match, parameter: string) =>
			parameter in parameters ? String(parameters[parameter]) : match
	);
}

export function formatInteger(
	activeLocale: Locale,
	value: bigint | number
): string {
	return new Intl.NumberFormat(activeLocale === 'ja' ? 'ja-JP' : 'en-US', {
		maximumFractionDigits: 0
	}).format(value);
}
