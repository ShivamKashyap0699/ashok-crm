import React from 'react'
import HomeIcon from '@mui/icons-material/Home'
import AssignmentIcon from '@mui/icons-material/Assignment'
import PhoneIcon from '@mui/icons-material/Phone'
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord'
import NotificationsIcon from '@mui/icons-material/Notifications'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import ContactPhoneOutlinedIcon from '@mui/icons-material/ContactPhoneOutlined'
import HistoryIcon from '@mui/icons-material/History'
import ListAltIcon from '@mui/icons-material/ListAlt'
import HeadsetIcon from '@mui/icons-material/Headset'
import BarChartIcon from '@mui/icons-material/BarChart'
import PeopleIcon from '@mui/icons-material/People'
import PhonelinkLockIcon from '@mui/icons-material/PhonelinkLock'
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings'
import SettingsIcon from '@mui/icons-material/Settings'

export default function Icon({ name, className = '' }) {
  const style = { color: 'var(--accent)', fontSize: 20 }
  switch (name) {
    case 'Dashboard':
      return <HomeIcon style={style} className={className} />
    case 'Leads':
      return <AssignmentIcon style={style} className={className} />
    case 'Dialer':
      return <PhoneIcon style={style} className={className} />
    case 'Recordings':
      return <FiberManualRecordIcon style={style} className={className} />
    case 'Reminders':
      return <NotificationsIcon style={style} className={className} />
    case 'Timeline':
      return <AccessTimeIcon style={style} className={className} />
    case 'Caller ID':
    case 'Call Logs':
      return <ListAltIcon style={style} className={className} />
    case 'Monitoring':
      return <HeadsetIcon style={style} className={className} />
    case 'Reports':
      return <BarChartIcon style={style} className={className} />
    case 'Team':
      return <PeopleIcon style={style} className={className} />
    case 'Calling':
      return <PhonelinkLockIcon style={style} className={className} />
    case 'Roles':
      return <AdminPanelSettingsIcon style={style} className={className} />
    case 'Form Fields':
      return <SettingsIcon style={style} className={className} />
    default:
      return <HomeIcon style={style} className={className} />
  }
}
