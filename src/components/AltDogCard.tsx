import { FocusRing, Ripple, useFocusRing } from 'actify';
import IPet from '@/common/interfaces/IPet';
import React from 'react';
import { useNavigate } from 'react-router';
import { usePetPhotoSrc } from '@/common/hooks/usePetPhotoSrc';

interface AltDogCardProps {
  dog: IPet;
}

export default function AltDogCard({ dog }: AltDogCardProps) {
  const navigate = useNavigate();
  const { isFocusVisible, focusProps } = useFocusRing();
  const ref = React.useRef<HTMLDivElement>(null);
  const { src, handleError } = usePetPhotoSrc(dog.picture_path);

  const onKeyPressed: React.KeyboardEventHandler<HTMLDivElement> = (e) => {
    if (e.key == ' ' || e.key == 'Enter') ref.current?.click();
  };

  return (
    <div
      role="link"
      {...focusProps}
      tabIndex={0}
      className="rounded-lg mt-2 p-4 shadow-md border cursor-pointer min-w-[165px] w-[165px] relative focus:outline-0"
      onClick={() => navigate(`/dogdetails/${dog.id}`)}
      onKeyUp={onKeyPressed}
      ref={ref}
      style={{
        backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
        color: 'var(--md-sys-color-on-surface)',
        borderColor: 'var(--md-sys-color-outline-variant)',
      }}
    >
      <Ripple />
      {src ? (
        <img
          src={src}
          alt={dog.name}
          onError={handleError}
          className="rounded-lg w-full h-[5rem] object-cover mb-2"
        />
      ) : (
        <div
          className="rounded-lg w-full h-[5rem] flex items-center justify-center font-bold text-[1.5rem] mb-2"
          style={{
            backgroundColor: 'var(--md-sys-color-surface-variant)',
            color: 'var(--md-sys-color-primary)',
          }}
        >
          {dog.name.charAt(0).toUpperCase()}
        </div>
      )}
      <span className="mt-2 font-normal">{dog.name}</span>
      {isFocusVisible && <FocusRing />}
    </div>
  );
}
