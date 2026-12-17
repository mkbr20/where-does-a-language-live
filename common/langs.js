// Language metadata shared by the four prototypes.
// g = column key in 2021 G13 tables, t = key in 2011-21 time series, f = family group, v = BCP-47 voice, s = SBS page
const FAM={
 sin:{n:'Chinese languages',c:'#C8102E'},
 sas:{n:'South Asian',c:'#E87722'},
 sea:{n:'Southeast Asian',c:'#00A3AD'},
 mea:{n:'Middle Eastern',c:'#7B3F98'},
 eur:{n:'European',c:'#1F5FAD'},
 pac:{n:'Pacific and Austronesian',c:'#2E9E44'},
 ind:{n:'First Nations',c:'#B5651D'},
 oth:{n:'Other',c:'#6B6B6B'}};
const LANGS=[
 {n:'Mandarin',g:'CL_Mandarin',t:'Mandar',f:'sin',v:'zh-CN',h:'你好，这是我的语言。',s:'https://www.sbs.com.au/language/chinese/zh-hans'},
 {n:'Cantonese',g:'CL_Canton',t:'Canton',f:'sin',v:'zh-HK',h:'你好，呢個係我嘅語言。',s:'https://www.sbs.com.au/language/chinese/zh-hans'},
 {n:'Arabic',g:'Arabic',t:'Arabic',f:'mea',v:'ar',h:'مرحبا، هذه لغتي.',s:'https://www.sbs.com.au/language/arabic/ar'},
 {n:'Vietnamese',g:'Vietnamese',t:'Viet',f:'sea',v:'vi-VN',h:'Xin chào, đây là ngôn ngữ của tôi.',s:'https://www.sbs.com.au/language/vietnamese/vi'},
 {n:'Punjabi',g:'IAL_Punjabi',t:'Punjabi',f:'sas',v:'pa-IN',h:'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਇਹ ਮੇਰੀ ਭਾਸ਼ਾ ਹੈ।',s:'https://www.sbs.com.au/language/punjabi/pa'},
 {n:'Greek',g:'Greek',t:'Gre',f:'eur',v:'el-GR',h:'Γεια σας, αυτή είναι η γλώσσα μου.',s:'https://www.sbs.com.au/language/greek/el'},
 {n:'Italian',g:'Italian',t:'Italian',f:'eur',v:'it-IT',h:'Ciao, questa è la mia lingua.',s:'https://www.sbs.com.au/language/italian/it'},
 {n:'Hindi',g:'IAL_Hindi',t:'Hindi',f:'sas',v:'hi-IN',h:'नमस्ते, यह मेरी भाषा है।',s:'https://www.sbs.com.au/language/hindi/en'},
 {n:'Spanish',g:'Spanish',t:'Spanish',f:'eur',v:'es-ES',h:'Hola, esta es mi lengua.',s:'https://www.sbs.com.au/language/spanish/es'},
 {n:'Nepali',g:'IAL_Nepali',t:'Nepali',f:'sas',v:'ne-NP',h:'नमस्ते, यो मेरो भाषा हो।',s:'https://www.sbs.com.au/language/nepali/ne'},
 {n:'Tagalog',g:'SAL_Tagalog',t:'Tagalog',f:'pac',v:'fil-PH',h:'Kumusta, ito ang aking wika.',s:'https://www.sbs.com.au/language/filipino/en'},
 {n:'Filipino',g:'SAL_Filipin',t:'Filipino',f:'pac',v:'fil-PH',h:'Kumusta, ito ang aking wika.',s:'https://www.sbs.com.au/language/filipino/en'},
 {n:'Korean',g:'Korean',t:'Korean',f:'sea',v:'ko-KR',h:'안녕하세요, 이것은 제 언어입니다.',s:'https://www.sbs.com.au/language/korean/ko'},
 {n:'Urdu',g:'IAL_Urdu',t:'Urdu',f:'sas',v:'ur-PK',h:'السلام علیکم، یہ میری زبان ہے۔',s:'https://www.sbs.com.au/language/urdu/ur'},
 {n:'Tamil',g:'Tamil',t:'Tamil',f:'sas',v:'ta-IN',h:'வணக்கம், இது என் மொழி.',s:'https://www.sbs.com.au/language/tamil/ta'},
 {n:'Persian (excl. Dari)',g:'Persian_ED',t:'Pe_ex_Da',f:'mea',v:'fa-IR',h:'سلام، این زبان من است.',s:'https://www.sbs.com.au/language/persian/fa'},
 {n:'Gujarati',g:'IAL_Guj',t:'Gujarati',f:'sas',v:'gu-IN',h:'નમસ્તે, આ મારી ભાષા છે.',s:'https://www.sbs.com.au/language/gujarati/gu'},
 {n:'Bengali',g:'IAL_Bengali',t:'Bengali',f:'sas',v:'bn-IN',h:'নমস্কার, এটা আমার ভাষা।',s:'https://www.sbs.com.au/language/bangla/bn'},
 {n:'Malayalam',g:'Malayalam',t:'Malayalam',f:'sas',v:'ml-IN',h:'നമസ്കാരം, ഇത് എന്റെ ഭാഷയാണ്.',s:'https://www.sbs.com.au/language/malayalam/ml'},
 {n:'Sinhalese',g:'IAL_Sinhal',t:'Sinhalese',f:'sas',v:'si-LK',h:'ආයුබෝවන්, මේ මගේ භාෂාවයි.',s:'https://www.sbs.com.au/language/sinhala/si'},
 {n:'Macedonian',g:'Macedon',t:'Mac',f:'eur',v:'mk-MK',h:'Здраво, ова е мојот јазик.',s:'https://www.sbs.com.au/language/macedonian/mk'},
 {n:'Croatian',g:'Croatian',t:'Croatian',f:'eur',v:'hr-HR',h:'Bok, ovo je moj jezik.',s:'https://www.sbs.com.au/language/croatian/hr'},
 {n:'Serbian',g:'Serbian',t:'Serbian',f:'eur',v:'sr-RS',h:'Здраво, ово је мој језик.',s:'https://www.sbs.com.au/language/serbian/sr'},
 {n:'German',g:'German',t:'German',f:'eur',v:'de-DE',h:'Hallo, das ist meine Sprache.',s:'https://www.sbs.com.au/language/german/de'},
 {n:'French',g:'French',t:'French',f:'eur',v:'fr-FR',h:'Bonjour, voici ma langue.',s:'https://www.sbs.com.au/language/french/fr'},
 {n:'Russian',g:'Russian',t:'Russian',f:'eur',v:'ru-RU',h:'Здравствуйте, это мой язык.',s:'https://www.sbs.com.au/language/russian/ru'},
 {n:'Portuguese',g:'Portuguese',t:'Portuguese',f:'eur',v:'pt-BR',h:'Olá, esta é a minha língua.',s:'https://www.sbs.com.au/language/portuguese/pt'},
 {n:'Polish',g:'Polish',t:null,f:'eur',v:'pl-PL',h:'Cześć, to jest mój język.',s:'https://www.sbs.com.au/language/polish/pl'},
 {n:'Turkish',g:'Turkish',t:'Turkish',f:'mea',v:'tr-TR',h:'Merhaba, bu benim dilim.',s:'https://www.sbs.com.au/language/turkish/tr'},
 {n:'Japanese',g:'Japan',t:'Japanes',f:'sea',v:'ja-JP',h:'こんにちは、これは私の言葉です。',s:'https://www.sbs.com.au/language/japanese/ja'},
 {n:'Thai',g:'Thai',t:'Thai',f:'sea',v:'th-TH',h:'สวัสดีครับ นี่คือภาษาของผม',s:'https://www.sbs.com.au/language/thai/th'},
 {n:'Khmer',g:'Khmer',t:null,f:'sea',v:'km-KH',h:'សួស្តី នេះគឺជាភាសារបស់ខ្ញុំ។',s:'https://www.sbs.com.au/language/khmer/km'},
 {n:'Indonesian',g:'SAL_Indon',t:'Indon',f:'pac',v:'id-ID',h:'Halo, ini bahasa saya.',s:'https://www.sbs.com.au/language/indonesian/id'},
 {n:'Samoan',g:'Samoan',t:null,f:'pac',v:'sm',h:"Talofa, o la'u gagana lenei.",s:'https://www.sbs.com.au/language/samoan/sm'},
 {n:'Afrikaans',g:'Afrikaans',t:null,f:'eur',v:'af-ZA',h:'Hallo, dit is my taal.',s:null},
 {n:'First Nations languages',g:'AIndLng',t:'Aus_In_La',f:'ind',v:null,h:null,s:null}];
const STATES={'New South Wales':'NSW','Victoria':'VIC','Queensland':'QLD','South Australia':'SA','Western Australia':'WA','Tasmania':'TAS','Northern Territory':'NT','Australian Capital Territory':'ACT','Other Territories':'OT'};
const fmt=n=>n==null?'–':Math.round(n).toLocaleString('en-AU');
const pct=(a,b,d=1)=>b>0?(100*a/b).toFixed(d)+'%':'–';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function speak(L){try{if(!L.h||!window.speechSynthesis)return false;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(L.h);u.lang=L.v;const vs=speechSynthesis.getVoices().filter(x=>x.lang.toLowerCase().startsWith(L.v.toLowerCase().slice(0,2)));if(vs.length)u.voice=vs.find(x=>x.lang.toLowerCase()===L.v.toLowerCase())||vs[0];u.rate=.95;speechSynthesis.speak(u);return true}catch(e){return false}}
