<?php
$request_path = parse_url($_SERVER["REQUEST_URI"] ?? "/", PHP_URL_PATH);
if(!$request_path){
  $request_path = "/";
}

$current_slug = "";
$category = "";
$category_items = [];

$f = fopen("data.csv","r");
while($line = fgetcsv($f)){
  $slug = $line[1] ?? "";
  if("/" . $slug . ".php" === $request_path){
    $current_slug = $slug;
    $category = $line[0] ?? "";
    break;
  }
}
fclose($f);

if($category){
  $f = fopen("data.csv","r");
  while($line = fgetcsv($f)){
    if(($line[0] ?? "") === $category){
      $category_items[] = [
        "slug" => $line[1] ?? "",
        "title" => $line[2] ?? ($line[3] ?? "")
      ];
    }
  }
  fclose($f);
}

$related_items = [];
if($category_items){
  $current_index = null;
  foreach($category_items as $i => $item){
    if($item["slug"] === $current_slug){
      $current_index = $i;
      break;
    }
  }

  if(isset($category_items[0]) && $category_items[0]["slug"] !== $current_slug){
    $related_items[] = $category_items[0];
  }

  if($current_index !== null){
    for($distance = 1; $distance < count($category_items) && count($related_items) < 8; $distance++){
      foreach([$current_index - $distance, $current_index + $distance] as $idx){
        if($idx < 0 || $idx >= count($category_items)) continue;
        $item = $category_items[$idx];
        if($item["slug"] === $current_slug) continue;

        $exists = false;
        foreach($related_items as $related){
          if($related["slug"] === $item["slug"]){
            $exists = true;
            break;
          }
        }
        if(!$exists){
          $related_items[] = $item;
        }
        if(count($related_items) >= 8) break;
      }
    }
  }

  foreach($category_items as $item){
    if(count($related_items) >= 8) break;
    if($item["slug"] === $current_slug) continue;

    $exists = false;
    foreach($related_items as $related){
      if($related["slug"] === $item["slug"]){
        $exists = true;
        break;
      }
    }
    if(!$exists){
      $related_items[] = $item;
    }
  }
}

$popular_items = [
  ["slug" => "number", "title" => "制御機器番号一覧"],
  ["slug" => "b_sq", "title" => "B種接地線の太さ計算"],
  ["slug" => "dt", "title" => "ダブルスロー（DT）の仕組み"],
  ["slug" => "ctt", "title" => "CTT 電流試験端子"],
  ["slug" => "ocr", "title" => "OCR 過電流継電器"],
  ["slug" => "v0", "title" => "V0 零相電圧"],
];

$popular_items = array_values(array_filter($popular_items, function($item) use ($current_slug){
  return ($item["slug"] ?? "") !== $current_slug;
}));
?>

<?php if($related_items): ?>
<h2>関連ページ</h2>
<ul class="top-links related-links">
<?php foreach($related_items as $item): ?>
<li><a href="<?= htmlspecialchars($item['slug'], ENT_QUOTES, 'UTF-8') ?>.php"><?= htmlspecialchars($item['title'], ENT_QUOTES, 'UTF-8') ?></a></li>
<?php endforeach; ?>
</ul>
<?php endif; ?>

<?php if($popular_items && !$should_noindex && !$is_home): ?>
<h2>よく読まれているページ</h2>
<ul class="top-links related-links">
<?php foreach(array_slice($popular_items, 0, 5) as $item): ?>
<li><a href="<?= htmlspecialchars($item['slug'], ENT_QUOTES, 'UTF-8') ?>.php"><?= htmlspecialchars($item['title'], ENT_QUOTES, 'UTF-8') ?></a></li>
<?php endforeach; ?>
</ul>
<?php endif; ?>


<?php
// Exactly one randomly selected book per page, using the previously provided Amazon affiliate links.
$recommended_books = [
  ["title" => "大写解 高圧受電設備", "topic" => "高圧受電設備の構造・機器を図解で学ぶ", "url" => "https://amzn.to/4fJ2QUA"],
  ["title" => "電気管理技術者必携", "topic" => "電気保安・点検業務の実務資料を探す", "url" => "https://amzn.to/4fyfztj"],
  ["title" => "電気Q&A 電気設備のトラブル事例", "topic" => "電気設備のトラブル事例を調べる", "url" => "https://amzn.to/4eMcTqR"],
  ["title" => "電気技術者のための失敗100選", "topic" => "現場の失敗・事故防止を学ぶ", "url" => "https://amzn.to/40RFJTd"],
  ["title" => "電気技術者の実務理論", "topic" => "短絡・地絡現象や保護協調の整定を学ぶ", "url" => "https://link.amazon/B05rQUKdL"],
];
$recommended_book = $recommended_books[random_int(0, count($recommended_books) - 1)];
?>
<aside class="amazon-book-recommendation" aria-label="Amazonおすすめ本（広告）" style="margin:32px 0 22px;padding:16px 18px;border:1px solid #e3e7e3;border-radius:10px;background:#f8faf8">
  <strong style="display:block;margin-bottom:6px">Amazonおすすめ本（広告）</strong>
  <p style="margin:0 0 8px"><?= htmlspecialchars($recommended_book["topic"], ENT_QUOTES, "UTF-8") ?></p>
  <a href="<?= htmlspecialchars($recommended_book["url"], ENT_QUOTES, "UTF-8") ?>" rel="sponsored nofollow noopener noreferrer" target="_blank"><?= htmlspecialchars($recommended_book["title"], ENT_QUOTES, "UTF-8") ?>をAmazonで見る</a>
  <p style="margin:5px 0 0;font-size:.82em;color:#666">Amazonのアソシエイトとして、でんきメモは適格販売により収入を得ています。</p>
</aside>
</main>



<div class="return">
  <a href="index.php">TOPに戻る</a>
</div>

</div>

</body>
</html>