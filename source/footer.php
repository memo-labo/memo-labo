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
// Exactly one randomly selected recommended book with its original image/link pair.
$recommended_books = [
  ["title" => "大写解 高圧受電設備", "image" => "/images/hon1.jpg", "url" => "https://amzn.to/4fJ2QUA"],
  ["title" => "電気管理技術者必携", "image" => "/images/dk1.jpg", "url" => "https://amzn.to/4fyfztj"],
  ["title" => "電気Q&A 電気設備のトラブル事例", "image" => "/images/trouble1.jpg", "url" => "https://amzn.to/4eMcTqR"],
  ["title" => "電気技術者のための失敗100選", "image" => "/images/sp1.jpg", "url" => "https://amzn.to/40RFJTd"],
  ["title" => "電気技術者の実務理論", "image" => "/images/jitumu.jpg", "url" => "https://link.amazon/B05rQUKdL"],
];
$recommended_book = $recommended_books[random_int(0, count($recommended_books) - 1)];
?>
<aside class="amazon-book-recommendation" aria-label="おすすめ本（広告）" style="width:min(100%,260px);box-sizing:border-box;margin:24px auto;padding:10px 12px;border:1px solid #e1e6ea;border-radius:8px;text-align:center;background:#fff">
  <div style="margin:0 0 10px;font-size:15px;font-weight:700;line-height:1.5;text-align:center;border:0;background:none;padding:0">おすすめ本</div>
  <a href="<?= htmlspecialchars($recommended_book["url"], ENT_QUOTES, "UTF-8") ?>" rel="sponsored nofollow noopener noreferrer" target="_blank" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-decoration:none;font-size:13px">
    <img src="<?= htmlspecialchars($recommended_book["image"], ENT_QUOTES, "UTF-8") ?>" alt="<?= htmlspecialchars($recommended_book["title"], ENT_QUOTES, "UTF-8") ?>の表紙" loading="lazy" style="max-width:125px;max-height:175px;width:auto;height:auto;object-fit:contain">
    <strong style="text-decoration:underline"><?= htmlspecialchars($recommended_book["title"], ENT_QUOTES, "UTF-8") ?></strong>
  </a>
  <p style="margin:7px 0 0;font-size:10px;color:#777;line-height:1.45">広告・Amazonアソシエイト｜適格販売により収入を得ています。</p>
</aside>
<script>(function(){const box=document.getElementById("amazon-book-recommendation");const main=box&&box.closest("main");if(!main)return;const headings=Array.from(main.children).filter(el=>/^H2$/i.test(el.tagName));const candidates=headings.slice(1);if(candidates.length){const target=candidates[Math.floor(Math.random()*candidates.length)];main.insertBefore(box,target);}else{const items=Array.from(main.children).filter(el=>el!==box&&!/^SCRIPT$/i.test(el.tagName)&&!el.classList.contains("related-pages"));if(items.length>3){const target=items[Math.max(2,Math.floor(items.length/2))];main.insertBefore(box,target);}}})();</script>
</main>



<div class="return">
  <a href="index.php">TOPに戻る</a>
</div>

</div>

</body>
</html>