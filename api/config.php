<?php
declare(strict_types=1);

header("Content-Type: application/json; charset=UTF-8");

$dbHost = "127.0.0.1";
$dbName = "db_klinik_annisa";
$dbUser = "root";
$dbPass = ""; // sesuaikan dengan password MySQL/Laragon/XAMPP kamu

$dsn = "mysql:host={$dbHost};dbname={$dbName};charset=utf8mb4";

try {
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode([
        "ok" => false,
        "message" => "Koneksi database gagal: " . $e->getMessage(),
    ]);
    exit;
}