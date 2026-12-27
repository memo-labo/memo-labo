<?php include("header.php"); ?>

<?php
function cat_prev($cat){
  echo '<ul class="top-links">';
  $f = fopen("data.csv","r");
  while($line = fgetcsv($f)){
    if($line[0] == $cat){
      echo <<< eof
  <li><a href="{$line[1]}.php">{$line[2]}</a></li>
eof;
    }
  }
  fclose($f);
  echo "</ul>";
}
?>

<section class="article-discovery portal-panel" aria-labelledby="discovery-heading">
  <div class="discovery-header">
    <h2 id="discovery-heading">画像から記事を探す</h2>
    <div class="discovery-controls" hidden>
      <button type="button" data-discovery-prev aria-label="前の画像">‹</button>
      <button type="button" data-discovery-toggle aria-label="自動スクロールを停止">停止</button>
      <button type="button" data-discovery-next aria-label="次の画像">›</button>
    </div>
  </div>
  <div class="discovery-viewport" aria-label="記事画像一覧" tabindex="0">
    <div class="discovery-track"></div>
    <p class="discovery-status" role="status">記事画像を読み込み中...</p>
  </div>
  <noscript>画像から記事を探す機能にはJavaScriptが必要です。</noscript>
</section>

<div class="portal-layout">
  <nav class="portal-navigation portal-panel" aria-label="記事カテゴリ">
    <h2>カテゴリーから探す</h2>
    <ul>
      <li><a href="#protection"><span class="portal-category-icon" aria-hidden="true">🛡️</span><span>保護継電器・保護協調</span></a></li>
      <li><a href="#switchgear"><span class="portal-category-icon" aria-hidden="true">⚡</span><span>高圧受電・遮断器</span></a></li>
      <li><a href="#transformer"><span class="portal-category-icon" aria-hidden="true">🔌</span><span>変圧器・高圧機器</span></a></li>
      <li><a href="#cable-ground"><span class="portal-category-icon" aria-hidden="true">🔧</span><span>ケーブル・接地・絶縁</span></a></li>
      <li><a href="#test"><span class="portal-category-icon" aria-hidden="true">📏</span><span>試験・測定・点検</span></a></li>
      <li><a href="#power"><span class="portal-category-icon" aria-hidden="true">🔋</span><span>非常電源・発電設備</span></a></li>
      <li><a href="#control"><span class="portal-category-icon" aria-hidden="true">🔀</span><span>制御・シーケンス</span></a></li>
      <li><a href="#rules-trouble"><span class="portal-category-icon" aria-hidden="true">📚</span><span>法規・理論・事故</span></a></li>
      <li><a href="#maintenance"><span class="portal-category-icon" aria-hidden="true">🏢</span><span>設備管理・環境</span></a></li>
      <li><a href="#tools"><span class="portal-category-icon" aria-hidden="true">🧮</span><span>便利ツール・その他</span></a></li>
      <li><a href="#site-operation"><span class="portal-category-icon" aria-hidden="true">💻</span><span>サイト運営・AI化</span></a></li>
      <li><a href="#electrical-work"><span class="portal-category-icon" aria-hidden="true">🛠️</span><span>電気工事士・施工管理</span></a></li>
      <li><a href="#building-maintenance"><span class="portal-category-icon" aria-hidden="true">🏙️</span><span>ビルメン・設備管理</span></a></li>
    </ul>
  </nav>
  <section class="popular-pages" aria-labelledby="popular-heading">
  <h2 id="popular-heading">リアルタイム人気ページランキング</h2>
  <p class="popular-description">直近24時間の閲覧数 TOP10（1分ごとに更新）</p>
  <ol id="popular-list" class="popular-list" hidden></ol>
  <p id="popular-status" role="status" aria-live="polite">ランキングを読み込み中...</p>
  <noscript>ランキングの表示にはJavaScriptが必要です。</noscript>
</section>
  <aside class="portal-sidebar">
    <!-- portal-profile -->
    <section class="portal-amazon portal-panel" aria-labelledby="portal-amazon-title">
    <h2 id="portal-amazon-title">Amazonおすすめ商品</h2>
    <div class="portal-amazon-list" data-amazon-sidebar>
      <p class="portal-amazon-status" role="status">商品を読み込み中...</p>
    </div>
    </section>
  </aside>
  <div class="portal-articles">
    <section class="portal-category portal-panel" aria-labelledby="protection">
<h2 id="protection">保護継電器・保護協調</h2>
<h3>OCR 過電流継電器 51</h3>
<?php cat_prev("ocr");?>
<h3>GR 地絡継電器 51G</h3>
<?php cat_prev("22");?>
<h3>DGR 地絡方向継電器 67</h3>
<?php cat_prev("28");?>
<h3>UVR 不足電圧継電器 27</h3>
<?php cat_prev("23");?>
<h3>OVGR 地絡過電圧継電器 64</h3>
<?php cat_prev("ovgr");?>
<h3>RPR 逆電力継電器 67</h3>
<?php cat_prev("rpr");?>
<h3>ZPD・V0</h3>
<?php cat_prev("34");?>
<h3>マルチリレー</h3>
<?php cat_prev("mu");?>
<h3>その他の保護継電器</h3>
<?php cat_prev("1");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="switchgear">
<h2 id="switchgear">高圧受電・開閉器・遮断器</h2>
<h3>送電・配電・受電方式</h3>
<?php cat_prev("souden");?>
<h3>PAS・SOG</h3>
<?php cat_prev("29");?>
<h3>UGS・MDS・区分開閉器</h3>
<?php cat_prev("24");?>
<h3>VCB 真空遮断器 52</h3>
<?php cat_prev("30");?>
<h3>LBS 高圧交流負荷開閉器</h3>
<?php cat_prev("31");?>
<h3>遮断器・開閉器・断路器</h3>
<?php cat_prev("2");?>
<h3>ブレーカー</h3>
<?php cat_prev("cb");?>
<h3>ヒューズ</h3>
<?php cat_prev("f");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="transformer">
<h2 id="transformer">変圧器・計器用変成器・高圧機器</h2>
<h3>変圧器</h3>
<?php cat_prev("3");?>
<h3>CT・VT・EVTなど計器用変成器</h3>
<?php cat_prev("4");?>
<h3>コンデンサ SC・リアクトル SR</h3>
<?php cat_prev("5");?>
<h3>避雷器 LA</h3>
<?php cat_prev("la");?>
<h3>計器・制御機器</h3>
<?php cat_prev("20");?>
<h3>APFC 55</h3>
<?php cat_prev("apfc");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="cable-ground">
<h2 id="cable-ground">ケーブル・接地・絶縁</h2>
<h3>高圧・低圧ケーブル</h3>
<?php cat_prev("32");?>
<h3>ケーブルシースアース</h3>
<?php cat_prev("shield");?>
<h3>接地（アース）</h3>
<?php cat_prev("19");?>
<h3>漏電・絶縁監視</h3>
<?php cat_prev("33");?>
<h3>メガー・絶縁抵抗測定</h3>
<?php cat_prev("25");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="test">
<h2 id="test">試験・測定・点検</h2>
<h3>耐圧試験（絶縁耐力試験）</h3>
<?php cat_prev("35");?>
<h3>測定機器・試験機</h3>
<?php cat_prev("7");?>
<h3>テスター</h3>
<?php cat_prev("26");?>
<h3>掃除・メンテナンス</h3>
<?php cat_prev("souji");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="power">
<h2 id="power">非常電源・発電設備</h2>
<h3>非常用自家発電設備</h3>
<?php cat_prev("18");?>
<h3>蓄電池（バッテリー）</h3>
<?php cat_prev("chiku");?>
<h3>太陽光発電設備</h3>
<?php cat_prev("6");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="control">
<h2 id="control">制御・シーケンス</h2>
<h3>リレー・シーケンス制御</h3>
<?php cat_prev("8");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="rules-trouble">
<h2 id="rules-trouble">法規・理論・事故</h2>
<h3>法規・規則</h3>
<?php cat_prev("10");?>
<h3>理論・現象</h3>
<?php cat_prev("11");?>
<h3>事故・トラブル</h3>
<?php cat_prev("12");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="maintenance">
<h2 id="maintenance">設備管理・環境</h2>
<h3>温度・湿度・空調管理</h3>
<?php cat_prev("ondo");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="tools">
<h2 id="tools">便利ツール・その他</h2>
<h3>便利プログラム・便利ツール</h3>
<?php cat_prev("15");?>
<ul class="top-links">
<li><a href="ocr_p.php">OCR 動作特性値 許容値計算プログラム</a></li>
</ul>
<h3>フリーソフト紹介</h3>
<?php cat_prev("16");?>
<h3>その他</h3>
<?php cat_prev("9");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="site-operation">
<h2 id="site-operation">サイト運営・AI化</h2>
<ul class="top-links">
<li><a href="ai_site.php">でんきメモ AI化の流れ｜GitHub＋Cloudflareへの移行とメリット</a></li>
</ul>
</section>

    <section class="portal-category portal-panel" aria-labelledby="electrical-work">
<h2 id="electrical-work">電気工事士・電気施工管理メモ</h2>
<h3>圧着端子・接続</h3>
<?php cat_prev("j-tanshi");?>
<h3>ネジ・ボルト・ナット</h3>
<?php cat_prev("j-neji");?>
<h3>アンカー</h3>
<?php cat_prev("j-ank");?>
<h3>コンセント</h3>
<?php cat_prev("j-con");?>
<h3>配管</h3>
<?php cat_prev("j-haikan");?>
<h3>電材・支持部材</h3>
<?php cat_prev("j-1");?>
<h3>電灯・照明</h3>
<?php cat_prev("j-light");?>
<h3>電気器具</h3>
<?php cat_prev("j-4");?>
<h3>配線・ケーブル・コード</h3>
<?php cat_prev("j-5");?>
<h3>工具</h3>
<?php cat_prev("j-kougu");?>
<h3>技術・ノウハウ・体験談</h3>
<?php cat_prev("j-skill");?>
<h3>その他</h3>
<?php cat_prev("j-3");?>
</section>

    <section class="portal-category portal-panel" aria-labelledby="building-maintenance">
<h2 id="building-maintenance">ビルメン・設備管理メモ</h2>
<h3>エレベーター・電気設備</h3>
<?php cat_prev("b-1");?>
<h3>水・給水・設備の原理</h3>
<?php cat_prev("b-4");?>
<h3>給排水配管</h3>
<?php cat_prev("b-haikan");?>
<h3>清掃・掃除</h3>
<?php cat_prev("b-3");?>
<h3>ビルメンの規則・資格・法律</h3>
<?php cat_prev("b-2");?>
<h3>その他</h3>
<?php cat_prev("b-5");?>
</section>
  </div>
</div>
<script defer src="/assets/popular-pages.js"></script>
<script type="module" src="/assets/article-discovery.mjs?v=2"></script>

<?php include("footer.php"); ?>
