import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { PhotoDeleteDialog } from './PhotoDeleteDialog';
import { Button } from '@/components/ui/button';

const meta: Meta<typeof PhotoDeleteDialog> = {
  title: 'Gallery/PhotoDeleteDialog',
  component: PhotoDeleteDialog,
};

export default meta;
type Story = StoryObj<typeof PhotoDeleteDialog>;

export const EnglishConfirmation: Story = {
  render: () => {
    const [open, setOpen] = useState(true);
    return (
      <div className="p-8">
        <Button onClick={() => setOpen(true)}>Open delete confirmation</Button>
        <PhotoDeleteDialog
          open={open}
          onOpenChange={setOpen}
          locale="en"
          onConfirm={() => setOpen(false)}
        />
      </div>
    );
  },
};

export const TurkishConfirmation: Story = {
  render: () => {
    const [open, setOpen] = useState(true);
    return (
      <div className="p-8">
        <Button onClick={() => setOpen(true)}>Silme onayını aç</Button>
        <PhotoDeleteDialog
          open={open}
          onOpenChange={setOpen}
          locale="tr"
          onConfirm={() => setOpen(false)}
        />
      </div>
    );
  },
};

export const Deleting: Story = {
  args: {
    open: true,
    locale: 'en',
    confirming: true,
    onOpenChange: () => undefined,
    onConfirm: () => undefined,
  },
};

export const ErrorState: Story = {
  args: {
    open: true,
    locale: 'en',
    error: 'The deletion request could not be published to any relay.',
    onOpenChange: () => undefined,
    onConfirm: () => undefined,
  },
};
