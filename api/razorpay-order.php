<?php
/* Askworx: forwards ONE kind of request (create a Razorpay order) from the Supabase payment function
   to Razorpay, so that Razorpay sees this website's fixed IP address (the one whitelisted for the API key).
   It stores no keys. The caller sends the key pair in the X-RZP-Auth header and it is passed straight on. */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if (isset($_GET['ip'])) {   // shows which address this server uses when it contacts Razorpay
  $c = curl_init('https://api.ipify.org');
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => 1, CURLOPT_TIMEOUT => 10]);
  $ip = curl_exec($c);
  echo json_encode(['outbound_ip' => $ip, 'server_addr' => $_SERVER['SERVER_ADDR'] ?? null, 'curl' => function_exists('curl_init')]);
  exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo '{"error":"POST only"}'; exit; }
$auth = $_SERVER['HTTP_X_RZP_AUTH'] ?? '';
if (strpos($auth, 'Basic ') !== 0 || strlen($auth) > 300) { http_response_code(400); echo '{"error":"Missing credentials"}'; exit; }
$raw = file_get_contents('php://input');
$j = json_decode($raw, true);
if (!is_array($j) || !isset($j['amount']) || !is_int($j['amount']) || $j['amount'] < 100 || ($j['currency'] ?? '') !== 'INR' || strlen($raw) > 4000) {
  http_response_code(400); echo '{"error":"Bad order request"}'; exit;
}
$c = curl_init('https://api.razorpay.com/v1/orders');
curl_setopt_array($c, [
  CURLOPT_POST => 1, CURLOPT_POSTFIELDS => $raw, CURLOPT_RETURNTRANSFER => 1, CURLOPT_TIMEOUT => 25,
  CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: ' . $auth],
]);
$res = curl_exec($c);
$code = (int) curl_getinfo($c, CURLINFO_HTTP_CODE);
if ($res === false || $code === 0) { http_response_code(502); echo json_encode(['error' => ['description' => 'Proxy could not reach Razorpay: ' . curl_error($c)]]); exit; }
http_response_code($code);
echo $res;
