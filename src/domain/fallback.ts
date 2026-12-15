import type { GatheringContext, Question, QuestionPack } from './types';

export function fallbackPack(context: GatheringContext): QuestionPack {
  const first = context.occasion === 'friends' ? '朋友聚餐只能選一種食物，你第一個想到什麼？' : context.occasion === 'class_group' ? '小組慶功只能選一種食物，你第一個想到什麼？' : '迎新聚餐只能選一種食物，你第一個想到什麼？';
  const questions: Question[] = [
    {id:'m1',game:'mind_match',question:first},
    {id:'m2',game:'mind_match',question:'突然多出一天假期，你最想去的地方是哪裡？請回答一個地點。'},
    {id:'m3',game:'mind_match',question:'如果我們一起開一家店，你第一個想到要賣什麼？請回答一種商品。'},
    {id:'s1',game:'spectrum',question:'週末突然空出一天，你的理想安排是？',leftLabel:'在家充電',rightLabel:'出門探險',followUp:'你最推薦哪一種充電方式？'},
    {id:'s2',game:'spectrum',question:'一起去沒去過的城市旅行，你比較像哪一派？',leftLabel:'行程排好排滿',rightLabel:'走到哪玩到哪',followUp:'分享一次計畫外的小驚喜吧。'},
    {id:'s3',game:'spectrum',question:'遇到一家沒吃過的餐廳，你通常會？',leftLabel:'點熟悉的最安心',rightLabel:'越沒吃過越想試',followUp:'有什麼食物讓你一試就愛上？'},
  ];
  return {questions,opening:'先從沒有標準答案的小問題開始，看看你們有多合拍。',source:'fallback',modelId:null,promptVersion:'fallback-v1',generatedAt:new Date().toISOString()};
}
export function simulatedAnswer(question: Question, index: number) {
  if (question.game === 'spectrum') return {game:'spectrum' as const,value:[22,57,85][index]};
  const choices: Record<string,string[]> = {m1:['火鍋','拉麵','火鍋'],m2:['海邊','日本','海邊'],m3:['咖啡','甜點','咖啡']};
  return {game:'mind_match' as const,text:(choices[question.id] ?? ['咖啡','甜點','咖啡'])[index]};
}
