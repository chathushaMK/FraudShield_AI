import { useNavigate } from 'react-router-dom';
import { Cpu } from 'lucide-react';
import Button from '@shared/components/common/Button';
import ModelPerformance from './ModelPerformance';

export default function AdminModelPerformance() {
  const navigate = useNavigate();

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="secondary" size="sm" leftIcon={<Cpu className="h-3.5 w-3.5" />} onClick={() => navigate('/admin/models')}>
          Open ML Model Registry
        </Button>
      </div>
      <ModelPerformance />
    </div>
  );
}
