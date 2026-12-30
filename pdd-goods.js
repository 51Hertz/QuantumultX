// Quantumult X script-response-body
// 从拼多多 App 商详接口响应中提取 goodsID / skus / groupTypes，并写入剪贴板
(function () {
  function isGoodsNode(node) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
    if (!(node.goodsID || node.goodsId || node.goods_id)) return false;
    return Array.isArray(node.skus) || Array.isArray(node.groupTypes) || Array.isArray(node.group_types);
  }

  var hits = [];
  function walk(node, depth) {
    if (!node || typeof node !== 'object' || depth > 10 || hits.length >= 12) return;
    if (isGoodsNode(node)) { hits.push(node); return; }
    var values = Array.isArray(node) ? node : Object.keys(node).map(function (k) { return node[k]; });
    for (var i = 0; i < values.length; i++) walk(values[i], depth + 1);
  }

  try {
    var body = ($response && $response.body) || '';
    var json = JSON.parse(body);
    walk(json, 0);
    if (!hits.length) { $done({}); return; }

    // 优先匹配请求 URL/请求体里的 goods_id，避免命中推荐位里的其他商品
    var reqText = '';
    try { reqText = (($request && $request.url) || '') + ' ' + (($request && $request.body) || ''); } catch (e) {}
    var wantMatch = reqText.match(/goods_id["'=:&\s]*(\d{6,})/);
    var want = wantMatch ? wantMatch[1] : '';

    var goods = null;
    for (var i = 0; i < hits.length; i++) {
      var gid = String(hits[i].goodsID || hits[i].goodsId || hits[i].goods_id || '');
      if (want && gid === want) { goods = hits[i]; break; }
    }
    if (!goods) {
      goods = hits.slice().sort(function (a, b) {
        return (b.skus || []).length - (a.skus || []).length;
      })[0];
    }

    var payload = {
      goods_id: String(goods.goodsID || goods.goodsId || goods.goods_id || ''),
      goods_name: goods.goodsName || goods.goods_name || goods.shortName || goods.short_name || '',
      skus: (goods.skus || []).map(function (s) {
        return {
          sku_id: String(s.skuID || s.skuId || s.sku_id || ''),
          specs: s.specs || s.spec || [],
          price: s.groupPrice != null ? s.groupPrice : (s.normalPrice != null ? s.normalPrice : (s.price != null ? s.price : null)),
          quantity: s.quantity != null ? s.quantity : (s.stock != null ? s.stock : null),
          is_onsale: s.isOnsale != null ? s.isOnsale : 1
        };
      }),
      group_types: (goods.groupTypes || goods.group_types || []).map(function (g) {
        return {
          group_id: String(g.groupID || g.groupId || g.group_id || ''),
          require_num: Number(g.requireNum || g.require_num || 0) || 0
        };
      })
    };

    var text = JSON.stringify(payload);
    // 先落持久化存储，万一剪贴板没生效还能取回来
    try { $prefs.setValueForKey(text, 'pdd_goods_last'); } catch (e) {}

    $notify(
      '拼多多货源',
      'goods ' + payload.goods_id,
      'SKU ' + payload.skus.length + ' 个 · 拼团 ' + payload.group_types.length + ' 个 · JSON 已复制到剪贴板',
      { 'update-pasteboard': text }
    );
  } catch (e) {}
  $done({});
})();
