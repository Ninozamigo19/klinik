<?php
declare(strict_types=1);

require_once __DIR__ . "/config.php";

$method = $_SERVER["REQUEST_METHOD"];

try {
    if ($method === "GET") {
        $q = trim((string)($_GET["q"] ?? ""));

        $sql = "
            SELECT
                k.no_kwitansi,
                k.tgl_kwitansi,
                k.id_klinik,
                kl.nama_klinik,
                kl.alamat AS alamat_klinik,
                kl.kota AS kota_klinik,
                k.no_pasien,
                p.nama_pasien,
                p.alamat,
                p.telp,
                k.kode_dokter,
                d.nama_dokter,
                d.spesialis,
                d.tarif AS tarif_dokter,
                k.total_obat,
                k.total_bayar
            FROM kwitansi k
            JOIN klinik kl ON kl.id_klinik = k.id_klinik
            JOIN pasien p ON p.no_pasien = k.no_pasien
            JOIN dokter d ON d.kode_dokter = k.kode_dokter
        ";

        $params = [];
        if ($q !== "") {
            $sql .= "
                WHERE k.no_kwitansi LIKE :q
                   OR k.no_pasien LIKE :q
                   OR p.nama_pasien LIKE :q
                   OR p.alamat LIKE :q
                   OR d.nama_dokter LIKE :q
            ";
            $params[":q"] = "%{$q}%";
        }

        $sql .= " ORDER BY k.tgl_kwitansi DESC, k.no_kwitansi DESC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $detailStmt = $pdo->prepare("
            SELECT
                dk.kode_obat AS kode,
                o.nama_obat AS nama,
                o.harga,
                dk.qty,
                dk.jumlah
            FROM detail_kwitansi dk
            JOIN obat o ON o.kode_obat = dk.kode_obat
            WHERE dk.no_kwitansi = :no_kwitansi
            ORDER BY dk.kode_obat ASC
        ");

        $data = array_map(function (array $r) use ($detailStmt): array {
            $detailStmt->execute([":no_kwitansi" => $r["no_kwitansi"]]);
            return [
                "id" => $r["no_kwitansi"],
                "noKwitansi" => $r["no_kwitansi"],
                "tglKwitansi" => $r["tgl_kwitansi"],
                "idKlinik" => (int)$r["id_klinik"],
                "namaKlinik" => $r["nama_klinik"],
                "alamatKlinik" => $r["alamat_klinik"],
                "kotaKlinik" => $r["kota_klinik"],
                "noPasien" => $r["no_pasien"],
                "namaPasien" => $r["nama_pasien"],
                "alamat" => $r["alamat"],
                "telp" => $r["telp"],
                "kodeDokter" => $r["kode_dokter"],
                "namaDokter" => $r["nama_dokter"],
                "spesialis" => $r["spesialis"],
                "tarifDokter" => (float)$r["tarif_dokter"],
                "totalObat" => (float)$r["total_obat"],
                "totalBayar" => (float)$r["total_bayar"],
                "obat" => array_map(function (array $item): array {
                    return [
                        "kode" => $item["kode"],
                        "nama" => $item["nama"],
                        "harga" => (float)$item["harga"],
                        "qty" => (int)$item["qty"],
                        "jumlah" => (float)$item["jumlah"],
                    ];
                }, $detailStmt->fetchAll()),
            ];
        }, $rows);

        echo json_encode(["ok" => true, "data" => $data]);
        exit;
    }

    if ($method === "POST") {
        $input = json_decode(file_get_contents("php://input"), true);
        if (!is_array($input)) {
            http_response_code(400);
            echo json_encode(["ok" => false, "message" => "Payload JSON tidak valid"]);
            exit;
        }

        $noKwitansi = trim((string)($input["noKwitansi"] ?? ""));
        $tglKwitansi = trim((string)($input["tglKwitansi"] ?? ""));
        $idKlinik = max(1, (int)($input["idKlinik"] ?? 1));
        $noPasien = trim((string)($input["noPasien"] ?? ""));
        $namaPasien = trim((string)($input["namaPasien"] ?? ""));
        $alamat = trim((string)($input["alamat"] ?? ""));
        $telp = trim((string)($input["telp"] ?? ""));
        $kodeDokter = trim((string)($input["kodeDokter"] ?? ""));
        $namaDokter = trim((string)($input["namaDokter"] ?? ""));
        $spesialis = trim((string)($input["spesialis"] ?? ""));
        $tarifDokter = max(0.0, (float)($input["tarifDokter"] ?? 0));
        $obatList = is_array($input["obat"] ?? null) ? $input["obat"] : [];

        if ($noKwitansi === "" || $tglKwitansi === "" || $noPasien === "" || $namaPasien === "" || $kodeDokter === "" || $namaDokter === "") {
            http_response_code(422);
            echo json_encode(["ok" => false, "message" => "Field wajib belum lengkap"]);
            exit;
        }

        $pdo->beginTransaction();

        // Pastikan klinik id=1 ada jika belum
        $pdo->prepare("
            INSERT IGNORE INTO klinik (id_klinik, nama_klinik, alamat, kota)
            VALUES (1, 'Klinik Annisa', 'Jl Percetakan Negara NO 2', 'Jakarta')
        ")->execute();

        // Upsert pasien
        $pdo->prepare("
            INSERT INTO pasien (no_pasien, nama_pasien, alamat, telp)
            VALUES (:no_pasien, :nama_pasien, :alamat, :telp)
            ON DUPLICATE KEY UPDATE
                nama_pasien = VALUES(nama_pasien),
                alamat = VALUES(alamat),
                telp = VALUES(telp)
        ")->execute([
            ":no_pasien" => $noPasien,
            ":nama_pasien" => $namaPasien,
            ":alamat" => $alamat,
            ":telp" => $telp,
        ]);

        // Upsert dokter
        $pdo->prepare("
            INSERT INTO dokter (kode_dokter, nama_dokter, spesialis, tarif)
            VALUES (:kode_dokter, :nama_dokter, :spesialis, :tarif)
            ON DUPLICATE KEY UPDATE
                nama_dokter = VALUES(nama_dokter),
                spesialis = VALUES(spesialis),
                tarif = VALUES(tarif)
        ")->execute([
            ":kode_dokter" => $kodeDokter,
            ":nama_dokter" => $namaDokter,
            ":spesialis" => $spesialis,
            ":tarif" => $tarifDokter,
        ]);

        // Gabungkan obat jika kode obat sama agar tidak bentrok composite PK (no_kwitansi, kode_obat)
        $obatByKode = [];
        foreach ($obatList as $item) {
            $kodeObat = trim((string)($item["kode"] ?? ""));
            $namaObat = trim((string)($item["nama"] ?? ""));
            $harga = max(0.0, (float)($item["harga"] ?? 0));
            $qty = max(1, (int)($item["qty"] ?? 1));
            if ($kodeObat === "" && $namaObat === "" && $harga <= 0) {
                continue;
            }
            if ($kodeObat === "") {
                $kodeObat = "OBT" . strtoupper(substr(md5($namaObat . microtime()), 0, 5));
            }
            if ($namaObat === "") {
                $namaObat = $kodeObat;
            }

            if (isset($obatByKode[$kodeObat])) {
                $obatByKode[$kodeObat]["qty"] += $qty;
                $obatByKode[$kodeObat]["harga"] = $harga;
            } else {
                $obatByKode[$kodeObat] = [
                    "kode" => $kodeObat,
                    "nama" => $namaObat,
                    "harga" => $harga,
                    "qty" => $qty,
                ];
            }
        }

        $totalObat = 0.0;
        foreach ($obatByKode as &$ob) {
            $ob["jumlah"] = $ob["harga"] * $ob["qty"];
            $totalObat += $ob["jumlah"];
        }
        unset($ob);

        $totalBayar = $totalObat + $tarifDokter;

        // Upsert kwitansi
        $pdo->prepare("
            INSERT INTO kwitansi (
                no_kwitansi, no_pasien, kode_dokter, tgl_kwitansi,
                id_klinik, total_obat, total_bayar
            ) VALUES (
                :no_kwitansi, :no_pasien, :kode_dokter, :tgl_kwitansi,
                :id_klinik, :total_obat, :total_bayar
            )
            ON DUPLICATE KEY UPDATE
                no_pasien = VALUES(no_pasien),
                kode_dokter = VALUES(kode_dokter),
                tgl_kwitansi = VALUES(tgl_kwitansi),
                id_klinik = VALUES(id_klinik),
                total_obat = VALUES(total_obat),
                total_bayar = VALUES(total_bayar)
        ")->execute([
            ":no_kwitansi" => $noKwitansi,
            ":no_pasien" => $noPasien,
            ":kode_dokter" => $kodeDokter,
            ":tgl_kwitansi" => $tglKwitansi,
            ":id_klinik" => $idKlinik,
            ":total_obat" => $totalObat,
            ":total_bayar" => $totalBayar,
        ]);

        // Hapus detail lama dulu sebelum insert ulang
        $pdo->prepare("DELETE FROM detail_kwitansi WHERE no_kwitansi = :no_kwitansi")
            ->execute([":no_kwitansi" => $noKwitansi]);

        $stmtObat = $pdo->prepare("
            INSERT INTO obat (kode_obat, nama_obat, harga)
            VALUES (:kode_obat, :nama_obat, :harga)
            ON DUPLICATE KEY UPDATE
                nama_obat = VALUES(nama_obat),
                harga = VALUES(harga)
        ");

        $stmtDetail = $pdo->prepare("
            INSERT INTO detail_kwitansi (no_kwitansi, kode_obat, qty, jumlah)
            VALUES (:no_kwitansi, :kode_obat, :qty, :jumlah)
        ");

        foreach ($obatByKode as $ob) {
            $stmtObat->execute([
                ":kode_obat" => $ob["kode"],
                ":nama_obat" => $ob["nama"],
                ":harga" => $ob["harga"],
            ]);
            $stmtDetail->execute([
                ":no_kwitansi" => $noKwitansi,
                ":kode_obat" => $ob["kode"],
                ":qty" => $ob["qty"],
                ":jumlah" => $ob["jumlah"],
            ]);
        }

        $pdo->commit();

        echo json_encode([
            "ok" => true,
            "message" => "Data kwitansi berhasil disimpan",
            "id" => $noKwitansi,
        ]);
        exit;
    }

    if ($method === "DELETE") {
        $id = trim((string)($_GET["id"] ?? ""));
        if ($id === "") {
            http_response_code(400);
            echo json_encode(["ok" => false, "message" => "Parameter id wajib diisi"]);
            exit;
        }

        $pdo->beginTransaction();
        // Wajib hapus detail_kwitansi dulu karena ON DELETE NO ACTION
        $pdo->prepare("DELETE FROM detail_kwitansi WHERE no_kwitansi = :id")
            ->execute([":id" => $id]);
        $pdo->prepare("DELETE FROM kwitansi WHERE no_kwitansi = :id")
            ->execute([":id" => $id]);
        $pdo->commit();

        echo json_encode(["ok" => true, "message" => "Data berhasil dihapus"]);
        exit;
    }

    http_response_code(405);
    echo json_encode(["ok" => false, "message" => "Method tidak diizinkan"]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode(["ok" => false, "message" => "Kesalahan server: " . $e->getMessage()]);
}