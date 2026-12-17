import type { GatheringContext, MindMatchQuestion, SpectrumQuestion } from './types';

type Topic = 'food' | 'outings' | 'daily' | 'imagination' | 'activities' | 'teamwork';
export type BankEntry = {
  topic: Topic;
  question: MindMatchQuestion | SpectrumQuestion;
  demoAnswers?: string[];
};
const mind = (id: string, topic: Topic, question: string, answers: string[], followUp: string): BankEntry => ({
  topic, question: { id: `bank-m-${id}`, game: 'mind_match', question, followUp }, demoAnswers: answers,
});
const spectrum = (id: string, topic: Topic, question: string, leftLabel: string, rightLabel: string, followUp: string): BankEntry => ({
  topic, question: { id: `bank-s-${id}`, game: 'spectrum', question, leftLabel, rightLabel, followUp },
});

// Authored basic questions, not live AI output. Examples stay in the private pack.
export const QUESTION_BANK: readonly BankEntry[] = [
  mind('meal', 'food', '聚餐只能點一種主食，你第一個想到什麼？', ['拉麵', '炒飯', '火鍋'], '選到一樣食物的人，最喜歡的吃法也一樣嗎？'),
  mind('drink', 'food', '一起等餐時想點杯飲料，你第一個想到哪一種？', ['紅茶', '奶茶', '檸檬水'], '你會選幾分糖、要不要冰？'),
  mind('snack', 'food', '桌上只能放一種大家分享的點心，你會帶什麼？', ['餅乾', '雞蛋糕', '洋芋片'], '聽完別人的選擇，哪一樣讓你也想吃？'),
  mind('breakfast', 'food', '明天早餐可以隨便選，你最想吃哪一樣？', ['蛋餅', '飯糰', '吐司'], '這份早餐一定要加什麼才完整？'),
  mind('holiday', 'outings', '突然多出一天假期，你最想去的地方是哪裡？', ['海邊', '山上', '公園'], '到了那裡，你第一件想做的事是什麼？'),
  mind('rain', 'outings', '出門玩遇到下雨，你最想改去哪一種室內場所？', ['電影院', '書店', '咖啡廳'], '誰願意推薦一個適合躲雨的地方？'),
  mind('picnic', 'outings', '一起去野餐，除了食物和水，你最想帶哪一件東西？', ['野餐墊', '桌遊', '相機'], '你選的東西可以讓大家多做哪件事？'),
  mind('city', 'outings', '如果能立刻出發旅行，你第一個想到哪座城市？', ['台南', '京都', '台東'], '如果只能待半天，你會先去哪一站？'),
  mind('morning', 'daily', '早上出門前，除了手機和鑰匙，你最不想忘記帶什麼？', ['耳機', '水壺', '雨傘'], '有沒有哪個隨身物品讓你特別安心？'),
  mind('relax', 'daily', '忙了一整天，最能讓你放鬆的一件事是什麼？', ['聽音樂', '散步', '洗澡'], '這件事適合自己做，還是找人一起？'),
  mind('color', 'daily', '用一種顏色代表今天的心情，你會選什麼？', ['黃色', '藍色', '綠色'], '願意的話，說說今天哪個小片刻像這個顏色。'),
  mind('desk', 'daily', '桌上只能多放一樣小東西，你會放什麼？', ['小盆栽', '公仔', '照片'], '你希望它實用一點，還是看了開心就好？'),
  mind('shop', 'imagination', '如果我們一起開一家店，你第一個想到要賣什麼？', ['咖啡', '甜點', '花束'], '把兩個答案放進同一家店，一起替它取個名字吧。'),
  mind('power', 'imagination', '只能選一種日常用得到的超能力，你想要什麼？', ['瞬間移動', '不會迷路', '快速入睡'], '明天起床後，你會先在哪裡用到它？'),
  mind('mascot', 'imagination', '替今天這一桌選一種動物當吉祥物，你想到什麼？', ['水豚', '貓', '企鵝'], '這隻吉祥物會有什麼招牌動作？'),
  mind('machine', 'imagination', '有台機器能幫你做一件日常小事，你最想交給它什麼？', ['洗碗', '摺衣服', '整理房間'], '省下來的時間，你最想拿來做什麼？'),
  mind('game', 'activities', '大家接下來一起玩個遊戲，你第一個想到哪一種？', ['桌遊', '你畫我猜', '接龍'], '這個遊戲最吸引你的地方是什麼？'),
  mind('sport', 'activities', '不用在意技術，選一種想和大家一起試的運動。', ['羽球', '游泳', '飛盤'], '如果有人第一次玩，你會先教他哪件事？'),
  mind('learn', 'activities', '如果有一堂免費體驗課，你最想試哪一種？', ['陶藝', '烘焙', '吉他'], '你喜歡有作品帶走，還是享受過程就好？'),
  mind('music', 'activities', '現在要放點背景音樂，你第一個想到哪一種曲風？', ['流行', '爵士', '輕音樂'], '你會認真聽歌，還是把音樂當背景？'),
  mind('supplies', 'teamwork', '一起辦小活動，你第一個想到要準備的物品是什麼？', ['海報', '飲料', '音響'], '你選的東西會幫活動多加什麼氣氛？'),
  mind('celebrate', 'teamwork', '完成一件小組任務後，最想用哪一種方式慶祝？', ['聚餐', '唱歌', '吃甜點'], '哪一種慶祝方式最容易讓大家都參加？'),
  mind('outing', 'teamwork', '大家第一次約出門，選一種最容易成行的活動。', ['吃飯', '逛市集', '散步'], '要讓這個約定成行，先決定哪件事最好？'),
  mind('souvenir', 'teamwork', '替今天的聚會留個小紀念，你想留下什麼？', ['合照', '明信片', '小卡片'], '這個紀念讓你想記住今天的哪一部分？'),
  spectrum('menu', 'food', '遇到一家沒吃過的餐廳，你通常怎麼點餐？', '選熟悉的口味', '試沒吃過的菜', '有沒有一道你原本不敢點、後來很喜歡的菜？'),
  spectrum('sharing', 'food', '一起聚餐，你喜歡怎麼點菜？', '各點各的', '多點幾道分享', '如果一起分享，你最想點哪一類？'),
  spectrum('taste', 'food', '選一道日常料理，你比較喜歡哪種味道？', '清爽簡單', '濃郁夠味', '你心中最能代表這種味道的料理是什麼？'),
  spectrum('dessert', 'food', '吃完正餐後，你的甜點胃通常是？', '已經很滿足', '還能再吃一份', '哪一種甜點會讓你改變主意？'),
  spectrum('travel', 'outings', '一起去沒去過的城市旅行，你比較像哪一派？', '事先排好行程', '當天隨興走走', '哪件事你會先安排，哪件事可以當天再決定？'),
  spectrum('holiday', 'outings', '週末突然空出一天，你的理想安排是？', '在家充電', '出門探險', '如果只剩兩個小時，你會怎麼安排？'),
  spectrum('route', 'outings', '散步時遇到兩條路，你會偏向哪一邊？', '熟悉安心的路', '沒走過的小路', '你有沒有一條想帶朋友走的路？'),
  spectrum('photos', 'outings', '到了風景很好的地方，你通常會？', '先用眼睛欣賞', '先拍照留念', '如果只能留下一張照片，你會拍什麼？'),
  spectrum('morning', 'daily', '有重要事情要做，你喜歡安排在哪個時段？', '早上精神最好', '晚上比較有靈感', '如果大家作息不同，什麼時間最容易約到？'),
  spectrum('sound', 'daily', '需要專心時，你喜歡周圍是什麼狀態？', '安安靜靜', '有一點背景聲', '什麼聲音對你來說最剛好？'),
  spectrum('free', 'daily', '今天突然空出一個小時，你會偏向？', '做熟悉的事', '試一件新鮮事', '如果現在就有這一小時，你會做什麼？'),
  spectrum('space', 'daily', '整理自己的桌面時，你喜歡？', '桌面盡量留白', '喜歡的東西放滿', '你桌上哪樣東西最有自己的風格？'),
  spectrum('magic', 'imagination', '如果有扇任意門，你會比較常用它去？', '熟悉喜歡的地方', '從沒到過的地方', '第一次打開這扇門，你想看到什麼？'),
  spectrum('shop', 'imagination', '假如一起開一家小店，你想讓它是？', '安靜放鬆角落', '熱鬧交流空間', '這家店會播放什麼樣的音樂？'),
  spectrum('robot', 'imagination', '有個機器人陪你過一天，你希望它比較像？', '安靜幫忙的助手', '一起聊天的夥伴', '你最想請它幫忙或聊哪件小事？'),
  spectrum('gift', 'imagination', '如果要收到一份小禮物，你比較喜歡？', '自己挑選實用款', '讓朋友準備驚喜', '什麼樣的小禮物會讓你印象深刻？'),
  spectrum('game', 'activities', '第一次玩新遊戲，你喜歡怎麼開始？', '先把規則讀完', '邊玩邊學就好', '如果兩種人一起玩，要怎麼開場最順？'),
  spectrum('movie', 'activities', '看電影或影集時，你比較喜歡？', '熟悉喜歡的類型', '嘗試不同的類型', '最近有什麼類型是你想試試看的？'),
  spectrum('class', 'activities', '參加體驗活動，你比較享受？', '慢慢做出作品', '動起來玩一場', '有沒有一個活動適合讓這一桌一起試？'),
  spectrum('music', 'activities', '聽到喜歡的音樂時，你通常是？', '安靜聽到最後', '想跟著唱或動', '有哪一首歌你一聽就想分享？'),
  spectrum('plan', 'teamwork', '大家一起安排活動，你喜歡怎麼開始？', '先選好明確方案', '先自由丟點子', '怎麼做能讓比較安靜的人也有機會提議？'),
  spectrum('meet', 'teamwork', '第一次和一群人聊天，你比較喜歡？', '兩三人慢慢聊', '整桌一起聊', '哪一種話題最容易讓你加入聊天？'),
  spectrum('finish', 'teamwork', '小組一起做一件事，你比較喜歡？', '分工後各自完成', '邊做邊交換想法', '如果同組的人偏好不同，可以怎麼配合？'),
  spectrum('invite', 'teamwork', '朋友臨時邀你出門，你通常偏向？', '提早約比較好', '現在出發也可以', '怎樣的邀約會讓你特別想參加？'),
];

export const preferredTopic: Record<GatheringContext['occasion'], Topic> = {
  orientation: 'daily', class_group: 'teamwork', friends: 'outings',
};
