// The private review form of one article: `/admin/content/reviews/{id}`. The API answers 404 to anyone but the
// editor and the reviewer the form was assigned to.
import { useRouter } from 'next/router'

import ReviewForm from 'src/views/admin/content/ReviewForm'

const ContentReviewFormPage = () => {
  const { id } = useRouter().query

  return <ReviewForm id={id} />
}

ContentReviewFormPage.acl = { action: 'read', subject: 'content' }

export default ContentReviewFormPage
