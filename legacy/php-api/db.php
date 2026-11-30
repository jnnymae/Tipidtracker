<?php
declare(strict_types=1);

function getDatabaseConnection(): PDO
{
    $host = '127.0.0.1';
    $database = 'tipidtracker';
    $username = 'root';
    $password = ''; // Default sa XAMPP kung wala pa kay gibutang nga password.

    return new PDO(
        "mysql:host=$host;dbname=$database;charset=utf8mb4",
        $username,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
}
