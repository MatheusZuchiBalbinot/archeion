# The disk has to be in the machine's zone.
data "aws_subnet" "api" {
  id = local.base.public_subnet_ids[0]
}

# The database's files and the machine's secrets, on a disk of their own: a new machine picks them up as the last one
# left them.
resource "aws_ebs_volume" "data" {
  availability_zone = data.aws_subnet.api.availability_zone
  type              = local.disk_type
  size              = local.data_disk_gb
  encrypted         = true

  tags = { Name = "${local.project}-data" }

  lifecycle {
    prevent_destroy = true
  }
}

# Stops the machine before taking the disk away, so Postgres shuts down cleanly when the machine is replaced.
resource "aws_volume_attachment" "data" {
  device_name                    = local.data_disk_device
  volume_id                      = aws_ebs_volume.data.id
  instance_id                    = aws_instance.api.id
  stop_instance_before_detaching = true
}
