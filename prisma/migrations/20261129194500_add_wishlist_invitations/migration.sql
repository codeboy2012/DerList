-- CreateTable
CREATE TABLE "wishlist_invitations" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "wishlistId" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "invitedUserId" TEXT NOT NULL,
    "role" "WishlistMemberRole" NOT NULL DEFAULT 'VIEWER',

    CONSTRAINT "wishlist_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_invitations_wishlistId_invitedUserId_key" ON "wishlist_invitations"("wishlistId", "invitedUserId");

-- CreateIndex
CREATE INDEX "wishlist_invitations_invitedUserId_idx" ON "wishlist_invitations"("invitedUserId");

-- CreateIndex
CREATE INDEX "wishlist_invitations_invitedById_idx" ON "wishlist_invitations"("invitedById");

-- CreateIndex
CREATE INDEX "wishlist_invitations_wishlistId_idx" ON "wishlist_invitations"("wishlistId");

-- AddForeignKey
ALTER TABLE "wishlist_invitations" ADD CONSTRAINT "wishlist_invitations_wishlistId_fkey" FOREIGN KEY ("wishlistId") REFERENCES "wishlists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_invitations" ADD CONSTRAINT "wishlist_invitations_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_invitations" ADD CONSTRAINT "wishlist_invitations_invitedUserId_fkey" FOREIGN KEY ("invitedUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
