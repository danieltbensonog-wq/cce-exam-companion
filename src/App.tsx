import { AdminApp } from './admin/AdminApp';
import { StudentApp } from './student/StudentApp';

export default function App() {
  const isAdmin = window.location.pathname.startsWith('/admin');
  return isAdmin ? <AdminApp /> : <StudentApp />;
}
