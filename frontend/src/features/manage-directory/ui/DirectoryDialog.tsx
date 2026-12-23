import {
  DISTRIBUTION_CENTER_FIELDS,
  distributionCenterRequest,
  initialDistributionCenterValues,
  validateDistributionCenter,
} from '../model/distributionCenterForm'
import {
  DRIVER_FIELDS,
  driverRequest,
  initialDriverValues,
  validateDriver,
} from '../model/driverForm'
import type { DirectoryEntry, DirectorySubmission } from '../model/form'
import {
  initialLogisticsPointValues,
  LOGISTICS_POINT_FIELDS,
  logisticsPointRequest,
  validateLogisticsPoint,
} from '../model/logisticsPointForm'
import {
  initialVehicleValues,
  validateVehicle,
  VEHICLE_FIELDS,
  vehicleRequest,
} from '../model/vehicleForm'
import DirectoryForm from './DirectoryForm'

type DirectoryDialogProps = DirectoryEntry & {
  title: string
  vehicleTypes: string[]
  onSave: (submission: DirectorySubmission) => Promise<void>
  onClose: () => void
}

const DirectoryDialog = (props: DirectoryDialogProps) => {
  const common = {
    title: props.title,
    isEditing: Boolean(props.record),
    vehicleTypes: props.vehicleTypes,
    onClose: props.onClose,
  }
  const save = async (submission: DirectorySubmission) => {
    if (
      'changes' in submission.request &&
      Object.keys(submission.request.changes).length === 0
    )
      return
    await props.onSave(submission)
  }
  switch (props.kind) {
    case 'drivers':
      return (
        <DirectoryForm
          {...common}
          code={props.record?.code}
          isPoint={false}
          initialValues={initialDriverValues(props.record)}
          fields={DRIVER_FIELDS}
          validate={validateDriver}
          onSave={(values) =>
            save({
              kind: props.kind,
              request: driverRequest(values, props.record),
            })
          }
        />
      )
    case 'vehicles':
      return (
        <DirectoryForm
          {...common}
          code={props.record?.code}
          isPoint={false}
          initialValues={initialVehicleValues(props.record)}
          fields={VEHICLE_FIELDS}
          validate={validateVehicle}
          onSave={(values) =>
            save({
              kind: props.kind,
              request: vehicleRequest(values, props.record),
            })
          }
        />
      )
    case 'distribution-centers':
      return (
        <DirectoryForm
          {...common}
          code={props.record?.code}
          isPoint={true}
          initialValues={initialDistributionCenterValues(props.record)}
          fields={DISTRIBUTION_CENTER_FIELDS}
          validate={validateDistributionCenter}
          onSave={(values) =>
            save({
              kind: props.kind,
              request: distributionCenterRequest(values, props.record),
            })
          }
        />
      )
    case 'logistics-points':
      return (
        <DirectoryForm
          {...common}
          code={props.record?.code}
          isPoint={true}
          initialValues={initialLogisticsPointValues(props.record)}
          fields={LOGISTICS_POINT_FIELDS}
          validate={validateLogisticsPoint}
          onSave={(values) =>
            save({
              kind: props.kind,
              request: logisticsPointRequest(values, props.record),
            })
          }
        />
      )
  }
}
export default DirectoryDialog
