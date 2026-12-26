import test from 'node:test';
import assert from 'node:assert/strict';
import {publicPrd, publicNotes, checkText} from '../assets/runtime/runtime/public/delivery.mjs';

test('external PRD removes only delimited private sections and internal decision lines',()=>{
  const text = '# 交付\r\n依据：D-01、D-03\r\n<!-- internal -->\r\nprivate@example.invalid\r\n<!-- /internal -->\r\n保留';
  assert.equal(publicPrd(text,'demo'),'# 交付\n保留');
  for (const bad of ['<!-- internal -->','<!-- /internal -->','<!-- internal -->\n<!-- internal -->\n<!-- /internal -->','<!-- internal -->hidden','<!-- note -->']) {
    assert.throws(()=>publicPrd('# 外部\n'+bad,'demo'));
  }
});
test('sensitive text blocks delivery without echoing flagged values',()=>{
  assert.equal(checkText('公开假设 D-02 与 F-v-01','正文'),'公开假设 D-02 与 F-v-01');
  for (const text of ['138 0000 0000','１３８－００００－００００','依据见 D-09','user@example.invalid','/Users/test/file','https://example.invalid','token Bearer abc','内部备注','API_KEY=fixture','shaping/05','13\u200b800000000']) {
    assert.throws(()=>checkText(text,'正文'),err=>err.message.startsWith('正文') && !err.message.includes(text));
  }
});
test('only explicit public fields leave the workspace, including resolved explanations',()=>{
  const note = {external:true,id:'internal-id',number:2,status:'resolved',target:'#private',
    title:'选择',content:'双片',requirementId:'F-pick-01',feedback:[{author:'test@example.invalid'}]};
  const prd = '### F-pick-01 选片';
  assert.deepEqual(publicNotes(prd,[note,{...note,external:'true'},{title:'private'}],'test'),
    [{number:2,title:'选择',content:'双片',rule:'F-pick-01'}]);
  assert.throws(()=>publicNotes('',[note],'test'),/匹配/);
  assert.throws(()=>publicNotes(prd,[{...note,content:'a@example.invalid'}],'test'),/疑似/);
});
