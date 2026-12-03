import * as ort from './runtime/ort.wasm.min.mjs';
import { hasLayoutEvidence, slotState } from './inspection.mjs';

const strings={
 ru:{back:'К репозиторию',eyebrow:'MVP · Компьютерное зрение',title:'Проверка боксов с линзами',intro:'Считайте штрихкоды коробочек с одного кадра и сверьте их с эталонной комплектацией.',choose:'Источник кадра',full:'Полный бокс',missing:'Нет коробочки',wrong:'Неверный код',unreadable:'Код закрыт',camera:'Камера',upload:'Загрузить фото',guide:'Снимайте сверху. Совместите бокс с рамкой и оставьте штрихкоды открытыми.',reference:'Эталонные штрихкоды',referenceHelp:'По одному коду на ячейку, по рядам слева направо',run:'Проверить кадр',capture:'Снять и проверить',result:'Сверка с эталоном',idle:'Выберите кадр или откройте камеру.',checking:'Считываю маркировку…',done:'Комплектация совпала',problem:'Обнаружено расхождение',declined:'Камера недоступна. Загрузите снимок или выберите пример.',failed:'Кадр обработать не удалось.',refError:'Укажите шесть ожидаемых кодов, по одному на строку.',match:'Совпало',statusMissing:'Нет коробочки',statusWrong:'Другой код',statusUnreadable:'Код не считался',sample:'Демонстрационные коробочки и тестовые штрихкоды.',own:'Кадр обрабатывается в браузере.',metrics:'Протокол испытаний',model:'Модель ONNX',credits:'Модель и лицензии',compare:(a,b)=>a+' / '+b+' совпадений',list:'Результаты по ячейкам'},
 en:{back:'Back to repository',eyebrow:'MVP · Computer vision',title:'Check contact lens box contents',intro:'Read individual carton barcodes in one shot and compare them with the expected contents.',choose:'Image source',full:'Complete box',missing:'Missing carton',wrong:'Wrong code',unreadable:'Obscured code',camera:'Camera',upload:'Upload photo',guide:'Shoot from above. Align the box with the guide and leave all barcodes visible.',reference:'Reference barcodes',referenceHelp:'One code per slot, in row order from left to right',run:'Check image',capture:'Capture and check',result:'Reference check',idle:'Choose an image or open the camera.',checking:'Reading the labels…',done:'Contents match',problem:'Discrepancy found',declined:'Camera unavailable. Upload a photo or choose an example.',failed:'The image could not be processed.',refError:'Enter six expected codes, one per line.',match:'Match',statusMissing:'Carton missing',statusWrong:'Different code',statusUnreadable:'Code unreadable',sample:'Demo cartons with test barcodes.',own:'The image is processed in your browser.',metrics:'Test results',model:'ONNX model',credits:'Model and licenses',compare:(a,b)=>a+' / '+b+' matches',list:'Slot-by-slot results'}
};
const guidance = {
  ru: {
    guide: 'Для бокса на шесть ячеек. Снимите сверху: оба ряда целиком в кадре, штрихкоды видны.',
    likelyMissing: 'Возможно, пустая ячейка', statusUnreadable: 'Упаковка видна, код не считался',
    review: 'Не удалось определить наличие', issueLayout: 'Сверка по этому кадру недоступна',
    issueLayoutNext: 'Не удалось сверить раскладку по обоим рядам. Переснимите бокс сверху или проверьте его вручную.',
    needsCheck: 'Есть ячейки для проверки', progress: (verified, review) => `${verified} совпало · ${review} проверить`,
    manualChoice: 'Проверка сотрудником', manualEmpty: 'Подтверждаю: пусто', manualOccupied: 'Подтверждаю: есть упаковка',
    reviewed: 'Проверено сотрудником', matchEvidence: 'Код считан и совпал', wrongEvidence: 'Другой считанный код',
    likelyEvidence: 'Оценка по изображению · ожидаемый код из эталона',
  },
  en: {
    guide: 'For a six-slot box. Shoot from above with both rows in frame and the barcodes visible.',
    likelyMissing: 'Likely empty', statusUnreadable: 'Carton visible, code unreadable',
    review: 'Could not determine occupancy', issueLayout: 'This image could not be verified',
    issueLayoutNext: 'The layout could not be matched in both rows. Retake the photo from above or check the box by hand.',
    needsCheck: 'Some slots need a check', progress: (verified, review) => `${verified} matched · ${review} to review`,
    manualChoice: 'Manual check', manualEmpty: 'Confirmed: empty', manualOccupied: 'Confirmed: carton present',
    reviewed: 'Manually checked', matchEvidence: 'Observed code matched', wrongEvidence: 'Different observed code',
    likelyEvidence: 'Image estimate · expected code from reference',
  },
};
const $=id=>document.getElementById(id);
const bind=value=>value.replace(/(?<![\p{L}\p{N}\p{M}-])((?:(?:а|в|и|к|о|с|у|я|до|за|из|на|не|но|об|от|по|со) +)+)(?=[«“"(\p{L}\p{N}])/giu,
  run=>run.replace(/ /g,'\u00a0'));
const params=new URLSearchParams(location.search);
const browserLocale=document.cookie.match(/(?:^|;\s*)(?:locale|NEXT_LOCALE)=(ru|en)/)?.[1];
let locale=params.get('lang')==='en'?'en':params.get('lang')==='ru'?'ru':browserLocale||'ru';
const read=(key,...args)=>{const a=guidance[locale][key]??strings[locale][key];const s=typeof a==='function'?a(...args):a;return locale==='ru'?bind(s):s;};
const buttons=[...document.querySelectorAll('[data-sample]')];
const photo=$('photo'), video=$('viewfinder');
const frame=document.createElement('canvas'), ctx=frame.getContext('2d',{willReadFrequently:true});
const patch=document.createElement('canvas'), pctx=patch.getContext('2d',{willReadFrequently:true});
const statusText={match:'matchEvidence',likelyMissing:'likelyMissing',wrong:'wrongEvidence',unreadable:'statusUnreadable',review:'review'};
let config, current='missing', media, prediction, issue, busy=false, ready=false, sessionPromise, reader, hints, version=0;

function session(){
  if(!sessionPromise){
    ort.env.wasm.numThreads=1;
    ort.env.wasm.wasmPaths=new URL('./runtime/',location.href).href;
    sessionPromise=ort.InferenceSession.create('./slot-occupancy.onnx',{executionProviders:['wasm']})
      .catch(e=>{sessionPromise=undefined;throw e;});
  }
  return sessionPromise;
}
function update(){
  document.documentElement.lang=locale;
  document.title=read('title');
  for(const node of document.querySelectorAll('[data-copy]')) node.textContent=read(node.dataset.copy);
  $('language').textContent=locale==='ru'?'EN':'RU';
  $('caption').textContent=read(current?'sample':'own');
  $('details').setAttribute('aria-label',read('list'));
  $('run').textContent=read(media?'capture':'run');
  $('run').disabled=busy||!ready;
  $('camera').disabled=busy||Boolean(media);
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.sample===current));
  const title=$('verdict'), sub=$('subresult');
  const matches=prediction?.filter(p=>p.state==='match').length;
  const open=prediction?.filter(p=>!['match','wrong'].includes(p.state)&&!p.manual).length;
  const hasWrong=prediction?.some(p=>p.state==='wrong');
  const allMatched=prediction&&matches===prediction.length;
  title.className='verdict';
  title.textContent=read(busy?'checking':issue??(!prediction?'idle':allMatched?'done':hasWrong?'problem':open?'needsCheck':'reviewed'));
  if(issue||hasWrong)title.classList.add('error');
  if(allMatched)title.classList.add('full');
  sub.textContent=issue==='issueLayout'?read('issueLayoutNext'):prediction?read('progress',matches,open):'';
  drawPrediction();
}
function drawPrediction(){
  const marks=$('markers'),rows=$('details');marks.replaceChildren();rows.replaceChildren();
  if(!prediction)return;
  for(const [i,p] of prediction.entries()){
    const item=document.createElement('li'), code=document.createElement('strong'), text=document.createElement('span');
    const label=String.fromCharCode(65+i);
    item.dataset.state=p.state;
    code.textContent=label+' · '+p.expected;
    text.textContent=read(statusText[p.state])+(p.state==='wrong'?' · '+p.observed:'');
    item.append(code,text);
    if(p.state==='likelyMissing'){
      const evidence=document.createElement('span');
      evidence.className='evidence';
      evidence.textContent=read('likelyEvidence');
      item.append(evidence);
    }
    if(!['match','wrong'].includes(p.state)){
      const decision=document.createElement('select');
      decision.setAttribute('aria-label',`${label} · ${read('manualChoice')}`);
      for(const [value,key] of [['','manualChoice'],['empty','manualEmpty'],['occupied','manualOccupied']]){
        decision.add(new Option(read(key),value,value===p.manual,value===p.manual));
      }
      decision.addEventListener('change',()=>{
        const selection=decision.value;
        p.manual=selection;
        update();
        rows.children[i]?.querySelector('select')?.focus();
      });
      item.append(decision);
    }
    rows.append(item);
    const [l,t,r,b]=config.slots[i];
    const mark=document.createElement('span'), tag=document.createElement('span'), letter=document.createElement('b');
    mark.className='marker '+p.state;
    Object.assign(mark.style,{left:l/config.width*100+'%',top:t/config.height*100+'%',width:(r-l)/config.width*100+'%',height:(b-t)/config.height*100+'%'});
    letter.textContent=label+(p.state==='match'?' ✓':p.state==='wrong'?' !':p.manual?' ✓':' ?');
    tag.append(letter);mark.append(tag);marks.append(mark);
  }
}
function stopCamera(){
  media?.getTracks().forEach(track=>track.stop());
  media=null;
  video.srcObject=null;
  video.hidden=true;
  photo.hidden=false;
  $('camera-guide').hidden=true;
}
function reset(){
  prediction=null;issue=null;busy=false;ready=false;
}
function drawImage(source,w,h){
  frame.width=config.width;frame.height=config.height;
  const ratio=config.width/config.height, sw=Math.min(w,h*ratio), sh=sw/ratio;
  ctx.drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh,0,0,config.width,config.height);
  photo.src=frame.toDataURL('image/jpeg',.92);
  ready=true;
}
async function loadPicture(kind,file=null){
  const token=++version;
  stopCamera();reset();current=kind;update();
  try{
    if(file?.size>24e6)throw Error('file too large');
    const blob=file||await fetch('./'+kind+'.jpg').then(r=>{if(!r.ok)throw Error('image');return r.blob();});
    const bitmap=await createImageBitmap(blob);
    try{if(token===version)drawImage(bitmap,bitmap.width,bitmap.height);}finally{bitmap.close();}
  }catch{if(token===version){issue='failed';photo.removeAttribute('src');}}
  if(token===version)update();
}
async function startCamera(){
  const token=++version;
  stopCamera();reset();current=null;update();
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
    if(token!==version){stream.getTracks().forEach(t=>t.stop());return;}
    media=stream;video.srcObject=stream;await video.play();
    if(token!==version)return;
    video.hidden=false;photo.hidden=true;$('camera-guide').hidden=false;ready=true;
  }catch{if(token===version){stopCamera();issue='declined';}}
  if(token===version)update();
}
function decode(bounds){
  const [l,t,r,b]=bounds;
  return readBarcode(l+47,t+179,r-l-94,80,true)
    ?? readBarcode(l+32,t+143,r-l-64,130,false)
    ?? readBarcode(l,t,r-l,b-t,false);
}
function readBarcode(x,y,w,h,preferCode128){
  const pixels=ctx.getImageData(x,y,w,h).data;
  const gray=new Uint8ClampedArray(w*h);
  for(let i=0;i<gray.length;i++)gray[i]=(pixels[4*i]+2*pixels[4*i+1]+pixels[4*i+2])/4;
  try{
    const source=new ZXing.RGBLuminanceSource(gray,w,h);
    const bitmap=new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(source));
    const decoded=preferCode128?new ZXing.Code128Reader().decode(bitmap,hints):reader.decodeWithState(bitmap);
    return decoded.getText().trim();
  }catch(e){
    if(e instanceof ZXing.NotFoundException || e instanceof ZXing.FormatException || e instanceof ZXing.ChecksumException)return null;
    throw e;
  }finally{reader.reset();}
}
function modelInput(indices){
  const size=config.size, plane=size*size, out=new Float32Array(indices.length*plane*3);
  const mean=[.485,.456,.406],std=[.229,.224,.225];
  patch.width=patch.height=size;
  for(const [n,i] of indices.entries()){
    const [l,t,r,b]=config.slots[i];
    pctx.drawImage(frame,l+24,t+30,r-l-48,b-t-70,0,0,size,size);
    const pixels=pctx.getImageData(0,0,size,size).data;
    for(let c=0;c<3;c++)for(let j=0;j<plane;j++)out[(n*3+c)*plane+j]=(pixels[4*j+c]/255-mean[c])/std[c];
  }
  return new ort.Tensor('float32',out,[indices.length,3,size,size]);
}
async function inspect(){
  if(!ready||busy)return;
  const expected=$('expected').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(expected.length!==config.slots.length){issue='refError';prediction=null;update();return;}
  const token=++version;
  prediction=null;issue=null;busy=true;update();
  try{
    if(media){
      if(!video.videoWidth) throw Error('camera frame unavailable');
      drawImage(video,video.videoWidth,video.videoHeight);stopCamera();
    }
    const observed=config.slots.map(decode);
    if(!hasLayoutEvidence(expected,observed)){
      issue='issueLayout';
      return;
    }
    const unread=observed.flatMap((code,i)=>code===null?[i]:[]);
    let scores=[];
    if(unread.length){
      const model=await session();
      if(token!==version)return;
      const input=modelInput(unread);
      try{
        const result=await model.run({input});
        try{scores=Array.from(result.empty_score.data);}
        finally{result.empty_score.dispose();}
      }finally{input.dispose();}
    }
    if(token!==version)return;
    prediction=expected.map((code,i)=>({expected:code,observed:observed[i],manual:'',
      state:slotState(code,observed[i],scores[unread.indexOf(i)])}));
  }catch(err){
    if(token===version){console.error(err);issue='failed';}
  }finally{if(token===version){busy=false;update();}}
}
async function boot(){
  config=await fetch('./lens-layout.json').then(r=>{if(!r.ok)throw Error('layout');return r.json();});
  hints=new Map();
  hints.set(ZXing.DecodeHintType.TRY_HARDER,true);
  hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.CODE_128,ZXing.BarcodeFormat.EAN_13,ZXing.BarcodeFormat.EAN_8,ZXing.BarcodeFormat.UPC_A,ZXing.BarcodeFormat.CODE_39]);
  reader=new ZXing.MultiFormatReader();reader.setHints(hints);
  $('expected').value=config.codes.join('\n');
  for(const button of buttons)button.addEventListener('click',()=>loadPicture(button.dataset.sample));
  $('upload').addEventListener('change',({target})=>{const file=target.files[0];target.value='';if(file)loadPicture(null,file);});
  $('expected').addEventListener('input',()=>{prediction=null;issue=null;update();});
  $('camera').addEventListener('click',startCamera);
  $('language').addEventListener('click',()=>{locale=locale==='ru'?'en':'ru';update();});
  $('run').addEventListener('click',inspect);
  window.addEventListener('pagehide',stopCamera);
  await loadPicture('missing');
}
boot().catch(err=>{console.error(err);issue='failed';update();});
