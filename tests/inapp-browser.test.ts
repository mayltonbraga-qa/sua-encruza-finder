import { detectInAppBrowser, openInBrowserSteps } from "../src/lib/inapp-browser.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// realistic user-agent strings
const UA = {
  instagramAndroid: "Mozilla/5.0 (Linux; Android 12; HUAWEI) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 320.0.0.34.109 Android (31/12; 480dpi; 1080x2340; HUAWEI; ...; pt_BR; 584123456)",
  instagramIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 Instagram 315.0.0.30.109 (iPhone14,5; iOS 17_2; pt_BR; pt-BR; scale=3.00; 1170x2532; 584123456)",
  facebookAndroid: "Mozilla/5.0 (Linux; Android 13; SM-A546E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.35.116;]",
  facebookIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 [FBAN/FBIOS;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.2;FBSS/3;FBID/phone;FBLC/pt_BR;FBOP/5]",
  messengerAndroid: "Mozilla/5.0 (Linux; Android 12; Pixel 6 Build/SQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0 Mobile Safari/537.36 [FB_IAB/MESSENGER;FBAV/430.0.0.0;]",
  tiktokAndroid: "Mozilla/5.0 (Linux; Android 11; moto g) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/118.0 Mobile Safari/537.36 trill_2023 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/32.0.4 ByteLocale/pt-BR",
  chromeAndroid: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  safariIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1",
  chromeDesktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  samsungInternet: "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36",
  lineApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/13.1.0",
};

check("Instagram (Android and iPhone)", [detectInAppBrowser(UA.instagramAndroid), detectInAppBrowser(UA.instagramIos)], ["Instagram", "Instagram"]);
check("Facebook (Android and iPhone)", [detectInAppBrowser(UA.facebookAndroid), detectInAppBrowser(UA.facebookIos)], ["Facebook", "Facebook"]);
check("Messenger is not confused with Facebook", detectInAppBrowser(UA.messengerAndroid), "Messenger");
check("TikTok", detectInAppBrowser(UA.tiktokAndroid), "TikTok");
check("Line", detectInAppBrowser(UA.lineApp), "Line");
check("normal browsers are NOT flagged (Chrome, Safari, desktop, Samsung Internet)",
  [UA.chromeAndroid, UA.safariIos, UA.chromeDesktop, UA.samsungInternet].map(detectInAppBrowser), [null, null, null, null]);
check("empty user agent is safe", detectInAppBrowser(""), null);

check("Android steps mention Chrome", openInBrowserSteps(UA.instagramAndroid).includes("Chrome"), true);
check("iPhone steps mention Safari", openInBrowserSteps(UA.instagramIos).includes("Safari"), true);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
