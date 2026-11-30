'use client';

import { useState } from 'react';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { BulkActions, WaitlistRowActions } from './WaitlistActions';

interface WaitlistEntry {
  id: string;
  name: string;
  email: string;
  interest: string;
  newsletter: boolean;
  createdAt: Date;
  approvedAt: Date | null;
}

interface WaitlistTableProps {
  entries: WaitlistEntry[];
  query: string;
}

/**
 * Client component for waitlist table — handles checkbox selection for bulk actions.
 */
export function WaitlistTable({ entries, query }: WaitlistTableProps) {
  const [selected, setSelected] = useState<string[]>([]);

  const pendingEntries = entries.filter((e) => !e.approvedAt);
  const allPendingIds = pendingEntries.map((e) => e.id);

  const toggleAll = () => {
    if (selected.length === allPendingIds.length) {
      setSelected([]);
    } else {
      setSelected(allPendingIds);
    }
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  return (
    <>
      <BulkActions selectedIds={selected} onClear={() => setSelected([])} />

      <div className="border-border bg-card overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-border border-b text-left">
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={selected.length > 0 && selected.length === allPendingIds.length}
                  onChange={toggleAll}
                  className="border-border bg-surface accent-accent h-4 w-4 rounded"
                  aria-label="Select all pending entries"
                />
              </th>
              <th className="text-muted-foreground px-4 py-3 font-medium">Name</th>
              <th className="text-muted-foreground hidden px-4 py-3 font-medium md:table-cell">
                Email
              </th>
              <th className="text-muted-foreground hidden px-4 py-3 font-medium lg:table-cell">
                Interest
              </th>
              <th className="text-muted-foreground hidden px-4 py-3 font-medium lg:table-cell">
                Joined
              </th>
              <th className="text-muted-foreground px-4 py-3 font-medium">Status</th>
              <th className="text-muted-foreground px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {entries.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-muted-foreground px-4 py-8 text-center">
                  {query ? 'No waitlist entries match your search.' : 'No waitlist entries yet.'}
                </td>
              </tr>
            ) : (
              entries.map((entry) => {
                const isPending = !entry.approvedAt;
                return (
                  <tr key={entry.id} className="hover:bg-surface/50 transition-colors">
                    <td className="px-4 py-3">
                      {isPending ? (
                        <input
                          type="checkbox"
                          checked={selected.includes(entry.id)}
                          onChange={() => toggleOne(entry.id)}
                          className="border-border bg-surface accent-accent h-4 w-4 rounded"
                          aria-label={`Select ${entry.name}`}
                        />
                      ) : (
                        <span className="block h-4 w-4" />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <span className="text-foreground font-medium">{entry.name}</span>
                        <span className="text-muted-foreground text-xs md:hidden">
                          {entry.email}
                        </span>
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      <span className="text-foreground">{entry.email}</span>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <span className="text-muted-foreground text-xs">{entry.interest}</span>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <span className="text-muted-foreground text-xs">
                        {formatDate(entry.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {entry.approvedAt ? (
                        <Badge variant="success">Approved</Badge>
                      ) : (
                        <Badge variant="warning">Pending</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <WaitlistRowActions entryId={entry.id} isPending={isPending} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
