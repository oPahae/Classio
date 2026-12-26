import {requireRole} from '../../lib/guard'
export const getServerSideProps=requireRole('teacher')
export {default} from '../../components/groupFiles'
