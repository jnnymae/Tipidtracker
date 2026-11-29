<?php
require_once __DIR__ . '/db.php';

try {
    getDatabaseConnection();
    echo 'Connected to the database!';
} catch (PDOException $e) {
    echo 'Connection failed: ' . $e->getMessage();
}