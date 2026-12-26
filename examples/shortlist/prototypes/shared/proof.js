export function layout(title,subtitle,body,link,label){
 document.querySelector('main').innerHTML='<header><strong>出片 / 工作样张</strong><a data-nav="'+link+'" href="./'+link+'.html">'+label+'</a></header><h1>'+title+'</h1><p>'+subtitle+'</p>'+body;
}
export const names=['潮线','远帆','潮线','落日'];
export function card(i,selected=false){
 return '<button aria-pressed="'+selected+'" data-id="'+i+'"><div class="photo p'+i+'"></div>0'+(i+1)+'　'+names[i]+'</button>';
}
