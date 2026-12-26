import {requireRole} from '../../lib/guard'
export const getServerSideProps=requireRole('student')
export {default} from '../../components/groupFiles'
