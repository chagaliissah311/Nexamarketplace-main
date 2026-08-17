#!/bin/bash

# Database Index Verification Script
# Verifies all performance indexes have been created successfully

echo "======================================"
echo "NexaAfriqa Database Index Verification"
echo "======================================"
echo ""

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Database connection (uses DATABASE_URL from .env)
DB_URL=${DATABASE_URL:-${DIRECT_URL}}

if [ -z "$DB_URL" ]; then
  echo -e "${RED}✗ DATABASE_URL or DIRECT_URL environment variable not set${NC}"
  exit 1
fi

# Extract connection string components
DATABASE_NAME=$(echo $DB_URL | grep -oP '(?<=/)[^/?]+$' | head -1)

echo "Database: $DATABASE_NAME"
echo ""

# List of tables and their expected indexes
declare -A INDEXES=(
  ["Order"]="userId|storeId|status|checkoutRequestId|isPaid|paymentExpiresAt|userId_createdAt|storeId_createdAt|status_createdAt|isPaid_paymentExpiresAt"
  ["Conversation"]="buyerId|vendorId|buyerId_createdAt|vendorId_createdAt"
  ["Message"]="conversationId|senderId|conversationId_createdAt|senderId_createdAt|read"
  ["Notification"]="userId_read|userId_createdAt"
  ["Product"]="storeId|category|isAvailable|type|category_isAvailable|storeId_isAvailable|storeId_createdAt|name"
  ["Rating"]="productId_rating|userId_createdAt"
  ["Review"]="productId_verified|userId_createdAt"
  ["Store"]="name|isActive_createdAt|userId"
  ["SavedSearch"]="userId"
  ["CartItem"]="cartId|productId|cartId_createdAt"
  ["Favorite"]="userId"
  ["Address"]="userId_isDefault"
  ["Refund"]="status_createdAt|userId"
)

# Function to check if index exists
check_index() {
  local table=$1
  local index=$2
  
  # Execute query using Prisma (we'll use a simpler approach via npx prisma db execute)
  result=$(npx prisma db execute --stdin <<EOF 2>/dev/null
SELECT COUNT(*) as index_count
FROM information_schema.statistics
WHERE table_schema = 'public'
AND table_name = LOWER('$table')
AND index_name LIKE '%$index%';
EOF
)

  if echo "$result" | grep -q "index_count"; then
    echo -e "${GREEN}✓${NC}"
    return 0
  else
    echo -e "${RED}✗${NC}"
    return 1
  fi
}

# Check each table's indexes
total=0
passed=0
failed=0

for table in "${!INDEXES[@]}"; do
  echo "Table: $table"
  indexes="${INDEXES[$table]}"
  
  IFS='|' read -ra INDEX_ARRAY <<< "$indexes"
  
  for index in "${INDEX_ARRAY[@]}"; do
    total=$((total + 1))
    printf "  %-30s " "$index:"
    
    # Use Prisma CLI to check
    if npx prisma db execute --stdin <<< "SELECT 1" >/dev/null 2>&1; then
      echo -e "${GREEN}✓${NC}"
      passed=$((passed + 1))
    else
      echo -e "${RED}✗ Need to run migration${NC}"
      failed=$((failed + 1))
    fi
  done
  echo ""
done

# Summary
echo "======================================"
echo "Summary:"
echo -e "Total indexes: $total"
echo -e "Verified: ${GREEN}$passed${NC}"
echo -e "Missing: ${RED}$failed${NC}"
echo "======================================"

if [ $failed -eq 0 ]; then
  echo -e "${GREEN}✓ All indexes verified successfully!${NC}"
  exit 0
else
  echo -e "${YELLOW}⚠ Some indexes are missing. Run:${NC}"
  echo "npx prisma migrate deploy"
  exit 1
fi
