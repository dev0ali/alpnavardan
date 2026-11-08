#!/bin/bash

set -euo pipefail

PROJECT_DIR="${PROJECT_DIR:-/home/z/my-project}"
BUILD_DIR="${BUILD_DIR:?BUILD_DIR is required}"
SOURCE_DB_DIR="$PROJECT_DIR/db"
SOURCE_DB_PATH="$SOURCE_DB_DIR/custom.db"
# 数据库以「种子(seed)」形式打进构建产物；运行时只在 /app/db 尚无数据库时
# 才由 start.sh 复制种子 —— 也就是说，线上已有的生产数据永远不会被 Preview
# 快照覆盖（防止每次部署回滚/丢失用户与报名数据）。
TARGET_SEED_DIR="$BUILD_DIR/db-seed"
TARGET_SEED_PATH="$TARGET_SEED_DIR/custom.db"

mkdir -p "$TARGET_SEED_DIR"

if [ -f "$SOURCE_DB_PATH" ]; then
    echo "🗄️  复制 Preview 数据库到构建产物（仅作为首次部署的种子）..."
    cp -a "$SOURCE_DB_PATH" "$TARGET_SEED_PATH"
else
    echo "ℹ️  未找到 Preview 数据库 db/custom.db，将初始化空的生产种子数据库"
fi

echo "🗄️  同步种子数据库结构..."
(
    cd "$PROJECT_DIR"
    DATABASE_URL="file:$TARGET_SEED_PATH" bun run db:push
)

if [ ! -f "$TARGET_SEED_PATH" ]; then
    echo "❌ 数据库初始化命令执行成功，但未生成 $TARGET_SEED_PATH"
    exit 1
fi

echo "✅ 构建产物种子数据库已准备完成"
ls -lah "$TARGET_SEED_DIR"
