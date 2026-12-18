# What the Infra workflow may do in EC2: read anything, and change only what carries the project's tag, which every
# stack's provider puts on its resources. Its calls, from CloudTrail, replace the machine, its disk's attachment and its
# address, and change the firewall's rules. A resource AWS makes untagged, such as a new network's default security
# group, has to be tagged by a person first.

locals {
  ec2_arn = "arn:aws:ec2:${var.region}:${local.account_id}"

  # The project's tag on the resource the call touches, or on the one it creates.
  tagged_resource = "aws:ResourceTag/${module.names.project_tag}"
  tagged_creation = "aws:RequestTag/${module.names.project_tag}"
}

data "aws_iam_policy_document" "infra_ec2" {
  #checkov:skip=CKV_AWS_107:ec2:Get* reaches GetPasswordData, which only applies to Windows machines, and the project runs none
  #checkov:skip=CKV_AWS_356:Describe and Get calls cannot be limited by resource; every write below needs the project tag
  # What Terraform reads before every plan and change.
  statement {
    sid       = "ReadEc2"
    actions   = ["ec2:Describe*", "ec2:Get*"]
    resources = ["*"]
  }

  # Created with the project's tag on.
  statement {
    sid = "CreateTagged"
    actions = [
      "ec2:CreateVpc",
      "ec2:CreateSubnet",
      "ec2:CreateInternetGateway",
      "ec2:CreateRouteTable",
      "ec2:CreateSecurityGroup",
      "ec2:CreateVolume",
      "ec2:AllocateAddress",
      "ec2:RunInstances",
    ]
    resources = [
      "${local.ec2_arn}:vpc/*",
      "${local.ec2_arn}:subnet/*",
      "${local.ec2_arn}:internet-gateway/*",
      "${local.ec2_arn}:route-table/*",
      "${local.ec2_arn}:security-group/*",
      "${local.ec2_arn}:volume/*",
      "${local.ec2_arn}:elastic-ip/*",
      "${local.ec2_arn}:instance/*",
    ]

    condition {
      test     = "StringEquals"
      variable = local.tagged_creation
      values   = [local.project]
    }
  }

  # A tagged machine's own system disk and network card, which no other call creates, from an image of Amazon's.
  statement {
    sid       = "LaunchWithItsDiskAndCard"
    actions   = ["ec2:RunInstances"]
    resources = ["${local.ec2_arn}:volume/*", "${local.ec2_arn}:network-interface/*"]
  }

  statement {
    sid       = "LaunchFromAmazonImages"
    actions   = ["ec2:RunInstances"]
    resources = ["arn:aws:ec2:${var.region}::image/*"]

    condition {
      test     = "StringEquals"
      variable = "ec2:Owner"
      values   = ["amazon"]
    }
  }

  # Tags written by the call that creates the resource.
  statement {
    sid       = "TagOnCreate"
    actions   = ["ec2:CreateTags"]
    resources = ["*"]

    condition {
      test     = "StringEquals"
      variable = "ec2:CreateAction"
      values = [
        "CreateVpc",
        "CreateSubnet",
        "CreateInternetGateway",
        "CreateRouteTable",
        "CreateSecurityGroup",
        "CreateVolume",
        "AllocateAddress",
        "RunInstances",
        "AuthorizeSecurityGroupIngress",
        "AuthorizeSecurityGroupEgress",
      ]
    }
  }

  # Everything else, on the project's resources alone: a call touching anything untagged is refused.
  statement {
    sid = "ChangeTagged"
    actions = [
      "ec2:CreateTags",
      "ec2:DeleteTags",
      "ec2:RunInstances",
      "ec2:CreateSubnet",
      "ec2:CreateRouteTable",
      "ec2:CreateSecurityGroup",
      "ec2:ModifyVpcAttribute",
      "ec2:DeleteVpc",
      "ec2:AttachInternetGateway",
      "ec2:DetachInternetGateway",
      "ec2:DeleteInternetGateway",
      "ec2:ModifySubnetAttribute",
      "ec2:DeleteSubnet",
      "ec2:CreateRoute",
      "ec2:ReplaceRoute",
      "ec2:DeleteRoute",
      "ec2:AssociateRouteTable",
      "ec2:DisassociateRouteTable",
      "ec2:ReplaceRouteTableAssociation",
      "ec2:DeleteRouteTable",
      "ec2:AuthorizeSecurityGroupIngress",
      "ec2:AuthorizeSecurityGroupEgress",
      "ec2:RevokeSecurityGroupIngress",
      "ec2:RevokeSecurityGroupEgress",
      "ec2:ModifySecurityGroupRules",
      "ec2:UpdateSecurityGroupRuleDescriptionsIngress",
      "ec2:UpdateSecurityGroupRuleDescriptionsEgress",
      "ec2:DeleteSecurityGroup",
      "ec2:StartInstances",
      "ec2:StopInstances",
      "ec2:RebootInstances",
      "ec2:TerminateInstances",
      "ec2:ModifyInstanceAttribute",
      "ec2:ModifyInstanceMetadataOptions",
      "ec2:ModifyInstanceCreditSpecification",
      "ec2:ModifyInstanceMaintenanceOptions",
      "ec2:MonitorInstances",
      "ec2:UnmonitorInstances",
      "ec2:AssociateIamInstanceProfile",
      "ec2:ReplaceIamInstanceProfileAssociation",
      "ec2:DisassociateIamInstanceProfile",
      "ec2:AttachVolume",
      "ec2:DetachVolume",
      "ec2:ModifyVolume",
      "ec2:DeleteVolume",
      "ec2:AssociateAddress",
      "ec2:DisassociateAddress",
      "ec2:ReleaseAddress",
    ]
    resources = ["*"]

    condition {
      test     = "StringEquals"
      variable = local.tagged_resource
      values   = [local.project]
    }
  }

  # A rule of a tagged group, and the card an address moves to with a tagged machine: each call still needs the group,
  # the address or the machine above.
  statement {
    sid = "RulesAndCardsOfTagged"
    actions = [
      "ec2:AuthorizeSecurityGroupIngress",
      "ec2:AuthorizeSecurityGroupEgress",
      "ec2:RevokeSecurityGroupIngress",
      "ec2:RevokeSecurityGroupEgress",
      "ec2:ModifySecurityGroupRules",
      "ec2:UpdateSecurityGroupRuleDescriptionsIngress",
      "ec2:UpdateSecurityGroupRuleDescriptionsEgress",
      "ec2:AssociateAddress",
      "ec2:DisassociateAddress",
    ]
    resources = ["${local.ec2_arn}:security-group-rule/*", "${local.ec2_arn}:network-interface/*"]
  }
}

resource "aws_iam_role_policy" "infra_ec2" {
  name   = "ec2"
  role   = aws_iam_role.infra.id
  policy = data.aws_iam_policy_document.infra_ec2.json
}
