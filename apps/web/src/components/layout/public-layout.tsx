import { Outlet } from 'react-router-dom';
import { MainHeader } from './main-header';

export function PublicLayout() {
  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container py-6 md:py-8">
        <Outlet />
      </main>
    </div>
  );
}
