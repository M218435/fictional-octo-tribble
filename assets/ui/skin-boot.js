/* 站点外壳：IOS 外观尽早落地，避免首帧先画成经典样式再跳变 */
(function () {
  try {
    var p = JSON.parse(localStorage.getItem("rtsx.ui.v1") || "{}");
    if (p && p.ios) document.documentElement.setAttribute("data-rtsx-skin", "ios");
  } catch (e) {}
})();