import type { Ref } from 'react';

/** Hidden. A button opens it with ref.current.click(). */
export const FileInput = ({ ref, onPick }: { ref: Ref<HTMLInputElement>; onPick: (file: File) => void }) => (
  <input
    ref={ref}
    type="file"
    accept="image/png,image/jpeg,image/webp,image/gif"
    className="vh"
    tabIndex={-1}
    aria-hidden="true"
    onChange={(e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) onPick(file);
    }}
  />
);
