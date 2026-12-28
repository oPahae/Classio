import { getUserFromReq } from '../lib/auth';
import Overview from '../components/overview';
export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  return user?.role === 'super_admin' ? { props: { user } } : { notFound: true };
}
export default function Page() {
  return <Overview />;
}
Page.shell = { title: 'Comparatif des centres' };
