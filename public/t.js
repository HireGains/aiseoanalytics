// HireGains Analytics Tracker
// Lightweight script that captures page views with referrer data.
// Add to your site: <script src="https://YOUR_DOMAIN/t.js" defer></script>
(function() {
  var endpoint = "https://ycpctlapburigdqfiybr.supabase.co/rest/v1/page_views";
  var apiKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljcGN0bGFwYnVyaWdkcWZpeWJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYwMTg4NDIsImV4cCI6MjA2MTU5NDg0Mn0.CSSt_KjBepSoeP0MOMtZJca7TE2WZTaOHHZkWGZXI5M";

  try {
    var data = {
      url: window.location.pathname,
      referrer: document.referrer || "",
      referrer_host: "",
      user_agent: navigator.userAgent,
      screen_width: window.screen.width,
      timestamp: new Date().toISOString()
    };

    // Extract referrer hostname
    if (data.referrer) {
      try { data.referrer_host = new URL(data.referrer).hostname; } catch(e) {}
    }

    // Don't track if referrer is same site (internal navigation)
    if (data.referrer_host && data.referrer_host === window.location.hostname) return;

    // Send via beacon (non-blocking, survives page unload)
    if (navigator.sendBeacon) {
      var blob = new Blob([JSON.stringify(data)], { type: "application/json" });
      navigator.sendBeacon(endpoint + "?apikey=" + apiKey, blob);
    } else {
      // Fallback for older browsers
      var xhr = new XMLHttpRequest();
      xhr.open("POST", endpoint, true);
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.setRequestHeader("apikey", apiKey);
      xhr.setRequestHeader("Authorization", "Bearer " + apiKey);
      xhr.send(JSON.stringify(data));
    }
  } catch(e) { /* silent fail */ }
})();
