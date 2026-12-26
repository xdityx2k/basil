import { Bar } from '../parts/basics.tsx';

export const Missing = () => (
  <>
    <Bar />
    <div className="load">
      <p>That isn’t here, or you don’t have access to it.</p>
    </div>
  </>
);
