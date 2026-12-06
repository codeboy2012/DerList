-- CreateTable
CREATE TABLE "wishlist_access_requests" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "wishlistId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "wishlist_access_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_access_requests_wishlistId_userId_key" ON "wishlist_access_requests"("wishlistId", "userId");

-- CreateIndex
CREATE INDEX "wishlist_access_requests_wishlistId_idx" ON "wishlist_access_requests"("wishlistId");

-- CreateIndex
CREATE INDEX "wishlist_access_requests_userId_idx" ON "wishlist_access_requests"("userId");

-- AddForeignKey
ALTER TABLE "wishlist_access_requests" ADD CONSTRAINT "wishlist_access_requests_wishlistId_fkey" FOREIGN KEY ("wishlistId") REFERENCES "wishlists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_access_requests" ADD CONSTRAINT "wishlist_access_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
