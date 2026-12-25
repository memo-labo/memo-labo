import assert from 'node:assert/strict';
import {test} from 'node:test';
import {selectArticles} from '../source/assets/article-discovery.mjs';

const rows=[
  {path:'/a.php',title:'A',images:['/images/a.jpg','/images/shared.png']},
  {path:'/b.php',title:'B',images:['/images/shared.png','/images/b.svg']},
  {path:'/c.php',title:'C',images:['https://example.com/c.jpg','//example.com/c.jpg']},
  {path:'/a.php',title:'A duplicate',images:['/images/other.jpg']},
  {path:'https://example.org/d.php',title:'D',images:['/images/d.png']},
  {path:'/e.php',title:'E',images:['/images/e.png']}
];
test('selects distinct local article/image pairs and filters unsafe and duplicate rows',()=>{
  const selected=selectArticles(rows,18,()=>0);
  assert.deepEqual(selected.map(r=>r.path),['/a.php','/b.php','/e.php']);
  assert.equal(new Set(selected.map(r=>r.image)).size,3);
  assert.notDeepEqual(selectArticles(rows,18,()=>.999),selected);
  assert.equal(selectArticles(rows,1,()=>0).length,1);
});
