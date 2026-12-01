import { SignIn } from '@clerk/nextjs';

export default function Page() {
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f2f4f7', padding: 24 }}><SignIn /></main>;
}
