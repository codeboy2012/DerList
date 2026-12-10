import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Mail, ShieldCheck, UserPlus, UserRound, Users } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { publicWishlistUrl } from '@/lib/wishlists/public-url';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  approveWishlistAccessRequestAction,
  declineWishlistAccessRequestAction,
  removeWishlistMemberAction,
  revokeWishlistInvitationAction,
} from './actions';
import { InviteForm } from './InviteForm';
import { PublicLinkCard } from './PublicLinkCard';
import { QrCodeCard } from './QrCodeCard';

export const metadata: Metadata = {
  title: `Share wishlist — ${siteConfig.name}`,
};

interface PageProps {
  params: Promise<{ id: string }>;
}

const roleLabels: Record<string, string> = {
  VIEWER: 'Can view',
  EDITOR: 'Can edit',
  OWNER: 'Owner',
};

export default async function ShareWishlistPage({ params }: PageProps) {
  const user = await requireUser();
  const { id } = await params;

  const wishlist = await prisma.wishlist.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      archived: true,
      slug: true,
      visibility: true,
      ownerId: true,
      owner: { select: { username: true } },
      accessRequests: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          createdAt: true,
          user: { select: { username: true, displayName: true } },
        },
      },
      members: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          role: true,
          createdAt: true,
          user: { select: { username: true, displayName: true } },
        },
      },
      invitations: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          role: true,
          createdAt: true,
          invitedUser: { select: { username: true, displayName: true } },
        },
      },
    },
  });

  if (!wishlist || wishlist.ownerId !== user.id) {
    notFound();
  }

  const publicIdentifier = wishlist.slug.trim() || wishlist.id;
  const publicUrl = publicWishlistUrl(wishlist.owner.username, publicIdentifier);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <Link href={`/wishlists/${id}`} aria-label="Back to wishlist">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-foreground text-xl font-semibold">Share wishlist</h1>
          <p className="text-muted-foreground truncate text-sm">{wishlist.title}</p>
        </div>
      </div>

      <PublicLinkCard
        wishlistId={wishlist.id}
        publicUrl={publicUrl}
        isPublic={wishlist.visibility === 'PUBLIC'}
        archived={wishlist.archived}
      />

      <QrCodeCard
        publicUrl={publicUrl}
        isPublic={wishlist.visibility === 'PUBLIC'}
        archived={wishlist.archived}
      />

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="text-accent h-4 w-4" aria-hidden />
            Invite someone
          </CardTitle>
          <CardDescription>
            Share a read-only view of this wishlist with another DerList account.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {wishlist.archived ? (
            <p className="border-warning/30 bg-warning/5 text-warning rounded-lg border px-3 py-2 text-xs">
              This wishlist is archived. Unarchive it before inviting anyone.
            </p>
          ) : (
            <InviteForm wishlistId={wishlist.id} />
          )}
        </CardContent>
      </Card>

      {wishlist.accessRequests.length > 0 && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="text-accent h-4 w-4" aria-hidden />
              Access requests
            </CardTitle>
            <CardDescription>
              People who asked for access from this list&apos;s public page. Approving adds them to
              the read-only shared view.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-border flex flex-col divide-y">
              {wishlist.accessRequests.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                  <span className="bg-accent/10 text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold uppercase">
                    {request.user.displayName.trim().charAt(0) || 'U'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">
                      {request.user.displayName}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      @{request.user.username} · Requested {formatDate(request.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <form action={approveWishlistAccessRequestAction}>
                      <input type="hidden" name="requestId" value={request.id} />
                      <Button type="submit" size="sm">
                        Approve
                      </Button>
                    </form>
                    <form action={declineWishlistAccessRequestAction}>
                      <input type="hidden" name="requestId" value={request.id} />
                      <Button type="submit" size="sm" variant="ghost">
                        Decline
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="text-accent h-4 w-4" aria-hidden />
            People with access
          </CardTitle>
          <CardDescription>
            {wishlist.members.length === 0
              ? 'Only you can see this wishlist right now.'
              : `${wishlist.members.length} ${
                  wishlist.members.length === 1 ? 'person has' : 'people have'
                } access.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {wishlist.members.length > 0 && (
            <ul className="divide-border flex flex-col divide-y">
              {wishlist.members.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                  <span className="bg-accent/10 text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold uppercase">
                    {member.user.displayName.trim().charAt(0) || 'U'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">
                      {member.user.displayName}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      @{member.user.username} · Joined {formatDate(member.createdAt)}
                    </p>
                  </div>
                  <Badge variant="accent">{roleLabels[member.role] ?? 'Can view'}</Badge>
                  <form action={removeWishlistMemberAction}>
                    <input type="hidden" name="memberId" value={member.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Remove
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          {wishlist.invitations.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="text-foreground flex items-center gap-2 text-sm font-medium">
                <Mail className="text-muted-foreground h-4 w-4" aria-hidden />
                Pending invitations
              </h2>
              <ul className="divide-border flex flex-col divide-y">
                {wishlist.invitations.map((invitation) => (
                  <li
                    key={invitation.id}
                    className="flex flex-wrap items-center gap-3 py-3 first:pt-0"
                  >
                    <UserRound className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate text-sm font-medium">
                        {invitation.invitedUser.displayName}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        @{invitation.invitedUser.username} · Invited{' '}
                        {formatDate(invitation.createdAt)}
                      </p>
                    </div>
                    <Badge variant="outline">Pending</Badge>
                    <form action={revokeWishlistInvitationAction}>
                      <input type="hidden" name="invitationId" value={invitation.id} />
                      <Button type="submit" size="sm" variant="ghost">
                        Revoke
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {wishlist.members.length === 0 &&
            wishlist.invitations.length === 0 &&
            wishlist.accessRequests.length === 0 && (
              <p className="text-muted-foreground text-sm">
                No one else has access yet. Send an invitation above.
              </p>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
