(function () {
  'use strict';
  var api = window.UUMGH, session = api.getSession();
  if (!session || !session.face) return;
  var cards = Array.from(document.querySelectorAll('[data-appearance]'));
  var states = new Map();
  cards.forEach(function (card) {
    var kind=card.dataset.appearance;
    states.set(kind,{sha:'',blob:null,url:null,ready:false});
    card.querySelector('img').src=kind==='avatar'?'/assets/avatars/'+session.face+'.jpg':'/assets/bg/bg-'+session.face+'.jpg';
    card.querySelector('input').addEventListener('change',function () { select(card); });
    card.querySelector('button').addEventListener('click',function () { upload(card); });
  });
  api.getAppearance().then(function (data) {
    cards.forEach(function (card) {
      var kind=card.dataset.appearance, state=states.get(kind);
      state.sha=data[kind].sha; state.ready=true;
      if(data[kind].preview) card.querySelector('img').src=data[kind].preview;
      if(kind==='avatar' && data[kind].preview) document.querySelector('[data-user-avatar]').src=data[kind].preview;
    });
  }).catch(function(error) { cards.forEach(function(card){ message(card,'读取图片失败：'+error.message); }); });
  function message(card,text) { card.querySelector('[data-appearance-message]').textContent=text; }
  async function encode(file,kind) {
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('请选择 JPG、PNG 或 WebP 图片。');
    if(file.size>20*1024*1024) throw new Error('原图不能超过 20MB。');
    var bitmap=await createImageBitmap(file);
    try {
      var limit=kind==='avatar'?640:2400;
      var factor=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));
      var canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*factor)); canvas.height=Math.max(1,Math.round(bitmap.height*factor));
      var ctx=canvas.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(var attempt=0;attempt<6;attempt++) {
        var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/jpeg',Math.max(.45,.88-attempt*.08));});
        if(!blob) throw new Error('浏览器无法处理这张图片，请更换图片。');
        if(blob.size<=400*1024) return blob;
        if(attempt>=2) {
          var smaller=document.createElement('canvas'); smaller.width=Math.max(1,Math.round(canvas.width*.8)); smaller.height=Math.max(1,Math.round(canvas.height*.8));
          smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height); canvas=smaller;
        }
      }
      throw new Error('图片压缩后仍超过 400KB，请选择尺寸较小的图片。');
    } finally { bitmap.close(); }
  }
  async function select(card) {
    var kind=card.dataset.appearance,state=states.get(kind),input=card.querySelector('input'),button=card.querySelector('button');
    var file=input.files[0]; if(!file)return;
    button.disabled=true; input.disabled=true; state.blob=null;
    message(card,'正在处理图片…');
    try {
      if(!state.ready) throw new Error('当前图片尚未读取成功，请刷新工作台后重试。');
      var blob=await encode(file,kind);
      if(state.url)URL.revokeObjectURL(state.url);
      state.blob=blob;state.url=URL.createObjectURL(blob);card.querySelector('img').src=state.url;
      card.querySelector('[data-appearance-file]').textContent=file.name+' · 上传大小 '+Math.ceil(blob.size/1024)+'KB';
      button.disabled=false;message(card,'预览已准备好，点击上传后保存。');
    } catch(error) { message(card,error.message); }
    finally { input.disabled=false; }
  }
  async function upload(card) {
    var kind=card.dataset.appearance,state=states.get(kind),button=card.querySelector('button'),input=card.querySelector('input');
    if(!state.blob)return;
    button.disabled=true;input.disabled=true;message(card,'正在上传并提交…');
    try {
      var result=await api.uploadAppearance(kind,state.blob,state.sha);
      state.sha=result.sha;state.blob=null;
      if(kind==='avatar')document.querySelector('[data-user-avatar]').src=state.url;
      message(card,result.warning?'已保存在服务器，但同步失败：'+result.warning:'已提交，点击侧边菜单「构建发布」更新前台。');
    } catch(error) { message(card,'上传失败：'+error.message);button.disabled=false; }
    finally { input.disabled=false; }
  }
})();
